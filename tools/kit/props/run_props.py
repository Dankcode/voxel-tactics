"""Run from the repository root with Python, mcp>=1,<2 and httpx. One active shape job at a time."""
import argparse
import asyncio
import fcntl
import io
from datetime import timedelta
import json
import os
import subprocess
import sys
import time
import uuid
from pathlib import Path

from PIL import Image
from zimage_vehicles import workflow

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.server.fastmcp import FastMCP

HERE = Path(__file__).resolve().parent
WORK = Path('output/prop-jobs')
JOBS = {j['id']: j for j in json.loads(Path('art/props/queue.json').read_text())}
server = FastMCP('Desktop Hunyuan3D 2.0 prop queue')

def checkpoint(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_bytes(data)
    tmp.replace(path)

@server.tool()
def process_prop(piece: str, desktop: str) -> str:
    """Upload one reference, run the desktop Hunyuan 2.0 checkpoint and retrieve its shape."""
    if piece not in JOBS:
        raise ValueError('Unknown kit piece')
    directory = WORK / 'jobs' / piece
    directory.mkdir(exist_ok=True, parents=True)
    receipt = directory / 'job.json'
    mesh = directory / 'raw.glb'
    if mesh.exists():
        return str(mesh)
    with httpx.Client(base_url=desktop, trust_env=False, timeout=90) as api:
        if not receipt.exists():
            image = WORK / 'inputs' / (piece + '.png')
            # Keep the three elevations and hero in the same layout as the vehicle workflow.
            guide = Image.new('RGB',(640,640),'white')
            with Image.open(image) as hero:
                guide.paste(hero.convert('RGB').resize((320,320), Image.Resampling.NEAREST),(0,0))
            with Image.open(WORK / 'art' / JOBS[piece]['sheet']) as strip:
                for index,location in enumerate([(320,0),(0,320),(320,320)]):
                    view=strip.crop((64*index,0,64*(index+1),64)).convert('RGBA').resize((320,320), Image.Resampling.NEAREST)
                    guide.paste(view,location,view)
            data=io.BytesIO()
            guide.save(data,format='PNG')
            token = uuid.uuid4().hex
            upload = api.post('/upload/image', files={'image': (token+'.png', data.getvalue(), 'image/png')})
            upload.raise_for_status()
            description = piece.replace('_',' ') + '. Urban tactical game prop. Preserve this individual piece and all openings. Materials: ' + ', '.join(JOBS[piece]['slots']) + '.'
            graph = workflow({'id':piece,'description':description},upload.json()['name'],int(token[:8],16))
            checkpoint(receipt, json.dumps({'client':token}).encode())
            submitted = api.post('/prompt', json={'prompt':graph,'client_id':token})
            submitted.raise_for_status()
            checkpoint(receipt, submitted.content)
        record = json.loads(receipt.read_text())
        if 'prompt_id' not in record:
            token = record['client']
            queue = api.get('/queue').raise_for_status().json()
            history = api.get('/history').raise_for_status().json()
            entries = queue['queue_running'] + queue['queue_pending'] + [v['prompt'] for v in history.values()]
            matches = [v[1] for v in entries if v[3].get('client_id') == token]
            if len(matches) != 1:
                raise RuntimeError(f'Unconfirmed submission for {piece}, desktop client {token}')
            record = {'prompt_id':matches[0]}
            checkpoint(receipt,json.dumps(record).encode())
        job_id = record['prompt_id']
        while True:
            history = api.get('/history/'+job_id).raise_for_status().json().get(job_id)
            if history:
                break
            time.sleep(5)
        if history['status']['status_str'] != 'success':
            raise RuntimeError(str(history['status']))
        for outputs in history['outputs']['10'].values():
            for item in outputs:
                if isinstance(item,dict) and item.get('filename','').endswith('.glb'):
                    raw = api.get('/view',params=item).raise_for_status().content
                    if raw[:4] != b'glTF' or len(raw) != int.from_bytes(raw[8:12],'little'):
                        raise ValueError('Incomplete desktop GLB')
                    checkpoint(mesh,raw)
                    return str(mesh)
        raise ValueError('Desktop returned no GLB')

async def run(args):
    params = StdioServerParameters(command=sys.executable,args=[str(Path(__file__).resolve()),'--serve'])
    async with stdio_client(params) as streams, ClientSession(*streams) as client:
        await client.initialize()
        for piece in list(JOBS)[:args.limit]:
            directory = WORK / 'jobs' / piece
            if (directory/'review.json').exists():
                continue
            print('Processing',piece,flush=True)
            response = await client.call_tool('process_prop',{'piece':piece,'desktop':args.desktop},read_timeout_seconds=timedelta(hours=6))
            if response.isError:
                raise RuntimeError(response.content)
            subprocess.run([args.blender,'-b','--factory-startup','--python-exit-code','1','-P',str(HERE/'fit.py'),'--',piece],check=True)
            subprocess.run(['node',str(HERE/'publish.mjs'),piece],check=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--serve',action='store_true')
    parser.add_argument('--desktop')
    parser.add_argument('--blender',default='blender')
    parser.add_argument('--limit',type=int)
    args=parser.parse_args()
    if args.serve:
        server.run()
    else:
        if not args.desktop:
            parser.error('--desktop is required')
        with (WORK/'queue.lock').open('w') as lock:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            asyncio.run(run(args))
