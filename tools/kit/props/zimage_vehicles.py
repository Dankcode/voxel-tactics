"""Run one desktop Z-Image -> Hunyuan workflow per vehicle. Working art stays in ignored output."""
import argparse
import fcntl
import json
import os
import subprocess
import time
import uuid
from pathlib import Path

import httpx
from PIL import Image

HERE=Path(__file__).resolve().parent
ROOT=Path('output/zimage-vehicles')
DEPLOY=Path('client/src/render/kit/vehicle-art')


def save(path,data):
    tmp=path.with_suffix('.tmp')
    tmp.write_bytes(data)
    tmp.replace(path)


def node(kind,**inputs):
    return {'class_type':kind,'inputs':inputs}


def workflow(vehicle,uploaded,seed):
    subject=vehicle['description']
    prompt=('Professional 64-pixel industrial urban tactics game pixel art model sheet. Four equally sized square panels on pure white, no dividers or text. '
            'Preserve exactly the reference layout, positions, orientation and scale: upper left front three-quarter, upper right head-on front, lower left straight rear, lower right side profile. '
            'The same finished subject in every panel. '+subject+' Strong silhouette. Pixel clusters define recessed openings, bright metal edge accents, angled panels, '
            'rubber and glass, restrained oxidation and chipped paint. Keep the undamaged paired parts symmetrical. No ground, people, scenery, cast shadows or lettering.')
    graph={
      'z1':node('LoadImage',image=uploaded),
      'z2':node('UNETLoader',unet_name='z_image_turbo_bf16.safetensors',weight_dtype='default'),
      'z3':node('CLIPLoader',clip_name='qwen_3_4b.safetensors',type='lumina2',device='default'),
      'z4':node('VAELoader',vae_name='ae.safetensors'),
      'z5':node('CLIPTextEncode',text=prompt,clip=['z3',0]),'z6':node('CLIPTextEncode',text='',clip=['z3',0]),
      'z7':node('VAEEncode',pixels=['z1',0],vae=['z4',0]),
      'z8':node('ModelSamplingAuraFlow',model=['z2',0],shift=3.0),
      'z9':node('KSampler',model=['z8',0],seed=seed,steps=9,cfg=1.0,sampler_name='res_multistep',scheduler='simple',positive=['z5',0],negative=['z6',0],latent_image=['z7',0],denoise=.66),
      'z10':node('VAEDecode',samples=['z9',0],vae=['z4',0]),
      'z11':node('SaveImage',images=['z10',0],filename_prefix='voxel-tactics/concepts/'+vehicle['id']),
      'z12':node('ImageCrop',image=['z10',0],width=320,height=320,x=0,y=0),
      'z13':node('ImageScale',image=['z12',0],upscale_method='area',width=64,height=64,crop='disabled'),
      'z14':node('ImageScale',image=['z13',0],upscale_method='nearest-exact',width=640,height=640,crop='disabled')
    }
    shape=json.loads((HERE/'workflow.json').read_text())
    del shape['1']
    shape['3']['inputs']['image']=['z14',0]
    shape['10']['inputs']['filename_prefix']='3d/voxel-tactics/zimage/'+vehicle['id']
    graph.update(shape)
    return graph


def generate(api,job,index):
    name=job['id'];folder=ROOT/name;receipt=folder/'receipt.json'
    if receipt.exists():
        prompt_id=json.loads(receipt.read_text())['prompt_id']
    else:
        token=uuid.uuid4().hex
        uploaded=api.post('/upload/image',files={'image':(token+'.png',(folder/'guide.png').read_bytes(),'image/png')}).raise_for_status().json()['name']
        graph=workflow(job,uploaded,67201+index)
        # Persist a client id before the request; an interrupted submission can be reconciled without duplicating it.
        intent=folder/'client-id'
        if intent.exists():
            previous=intent.read_text()
            q=api.get('/queue').raise_for_status().json()
            hist=api.get('/history').raise_for_status().json()
            matches=[v[1] for v in q['queue_running']+q['queue_pending']+[h['prompt'] for h in hist.values()] if v[3].get('client_id')==previous]
            if len(matches)!=1: raise RuntimeError('Could not reconcile desktop receipt for '+name)
            prompt_id=matches[0]
        else:
            save(intent,token.encode())
            reply=api.post('/prompt',json={'prompt':graph,'client_id':token})
            if reply.is_client_error:
                intent.unlink()
                raise ValueError(reply.text)
            prompt_id=reply.raise_for_status().json()['prompt_id']
        save(receipt,json.dumps({'prompt_id':prompt_id}).encode())
    print(name,prompt_id,flush=True)
    while True:
        h=api.get('/history/'+prompt_id).raise_for_status().json().get(prompt_id)
        if h:break
        time.sleep(5)
    if h['status']['status_str']!='success': raise RuntimeError(str(h['status']['messages'][-2:]))
    for stage,ext,target in [('z11','.png','sheet.png'),('10','.glb','raw.glb')]:
        items=[i for values in h['outputs'][stage].values() if isinstance(values,list) for i in values if isinstance(i,dict) and i.get('filename','').endswith(ext)]
        item,=items
        data=api.get('/view',params={k:item[k] for k in ('filename','type','subfolder')}).raise_for_status().content
        if ext=='.glb' and (data[:4]!=b'glTF' or int.from_bytes(data[8:12],'little')!=len(data)):raise ValueError('Incomplete mesh')
        save(folder/target,data)
    with Image.open(folder/'sheet.png') as sheet:
        if sheet.size!=(640,640):raise ValueError('Invalid concept dimensions')
        strip=Image.new('RGB',(640,224),'white')
        for i,(x,y) in enumerate([(320,0),(0,320),(320,320)]):
            view=sheet.crop((x,y,x+320,y+320)).resize((64,64),Image.Resampling.LANCZOS)
            strip.paste(view.resize((192,192),Image.Resampling.NEAREST),(32+192*i,16))
        strip.save(folder/'turnaround.png')


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--desktop',required=True)
    parser.add_argument('--blender',default='blender')
    args=parser.parse_args()
    with (ROOT/'worker.lock').open('w') as lock, httpx.Client(base_url=args.desktop,timeout=150,trust_env=False) as api:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        for index,job in enumerate(json.loads((ROOT/'vehicles.json').read_text())):
            folder=ROOT/job['id']
            if (folder/'complete.json').exists():continue
            if not ((folder/'raw.glb').exists() and (folder/'turnaround.png').exists()):generate(api,job,index)
            subprocess.run([args.blender,'-b','--factory-startup','--python-exit-code','1','-P',str(HERE/'fit.py'),'--',job['id']],env={**os.environ,'VOXEL_VEHICLE_WORK':str(ROOT.resolve())},check=True)
            status=json.loads((folder/'candidate.json').read_text())
            if status['accepted']:
                subprocess.run(['node',str(HERE/'vehicle-texture.mjs'),job['id']],check=True)
                for image in ['guide.png','sheet.png','turnaround.png']:
                    (folder/image).unlink(missing_ok=True)
            save(folder/'complete.json',json.dumps(status).encode())
            print(job['id'],status,flush=True)


if __name__=='__main__':main()
