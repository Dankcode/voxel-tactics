const node = (class_type, inputs) => ({ class_type, inputs });
const wait = ms => new Promise(r => setTimeout(r, ms));

export const describe = theme => `A single square block of land, a complete miniature game level seen from high above at a steep three-quarter angle, the whole square fully visible with empty margin around it, isolated on a plain flat light grey studio background. ${theme} The buildings are simple upright boxes set square to the edges of the land, standing well apart, with clearly visible doors and windows. Open ground between everything. Realistic, photographic detail, soft even overcast light, matte materials. No people, no text.`;

export class Desktop {
    constructor(url = process.env.COMFYUI_URL) { if (!url) throw Error('Set COMFYUI_URL to the address of ComfyUI on the desktop PC, for example COMFYUI_URL=http://my-pc:8188'); this.url = url.replace(/\/$/, ''); }
    async call(path, body) {
        for (let turn = 0; ; turn++) try { const r = await fetch(this.url + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined); if (!r.ok) throw Error(`ComfyUI answered ${r.status}: ${(await r.text()).slice(0, 600)}`); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (turn > 2 || /answered 4/.test(e.message)) throw e; await wait(1500); }
    }
    graph(prompt, seeds, folder) {
        const g = {
            zm: node('UNETLoader', { unet_name: 'z_image_turbo_bf16.safetensors', weight_dtype: 'fp8_e4m3fn' }), zs: node('ModelSamplingAuraFlow', { model: ['zm', 0], shift: 3 }), zc: node('CLIPLoader', { clip_name: 'qwen_3_4b.safetensors', type: 'lumina2', device: 'default' }), zv: node('VAELoader', { vae_name: 'ae.safetensors' }), zp: node('CLIPTextEncode', { text: prompt, clip: ['zc', 0] }), zn: node('ConditioningZeroOut', { conditioning: ['zp', 0] }),
            tm: node('UNETLoader', { unet_name: 'triposplat_fp16.safetensors', weight_dtype: 'default' }), tc: node('CLIPVisionLoader', { clip_name: 'dino_v3_vit_h.safetensors' }), td: node('VAELoader', { vae_name: 'triposplat_vae_decoder_fp16.safetensors' }), tf: node('VAELoader', { vae_name: 'flux2-vae.safetensors' }), tb: node('LoadBackgroundRemovalModel', { bg_removal_name: 'birefnet.safetensors' })
        };
        seeds.forEach((seed, i) => Object.assign(g, {
            [`l${i}`]: node('EmptySD3LatentImage', { width: 1280, height: 1280, batch_size: 1 }), [`k${i}`]: node('KSampler', { model: ['zs', 0], seed, steps: 9, cfg: 1, sampler_name: 'res_multistep', scheduler: 'simple', positive: ['zp', 0], negative: ['zn', 0], latent_image: [`l${i}`, 0], denoise: 1 }), [`i${i}`]: node('VAEDecode', { samples: [`k${i}`, 0], vae: ['zv', 0] }), [`picture${i}`]: node('SaveImage', { images: [`i${i}`, 0], filename_prefix: `${folder}/concept` }),
            [`r${i}`]: node('RemoveBackground', { bg_removal_model: ['tb', 0], image: [`i${i}`, 0] }), [`p${i}`]: node('TripoSplatPreprocessImage', { image: [`i${i}`, 0], mask: [`r${i}`, 0], erode_radius: 1, size: 1024 }), [`q${i}`]: node('TripoSplatConditioning', { clip_vision: ['tc', 0], vae: ['tf', 0], image: [`p${i}`, 0] }), [`s${i}`]: node('KSampler', { model: ['tm', 0], seed: 46, steps: 20, cfg: 3, sampler_name: 'dpmpp_2m', scheduler: 'simple', positive: [`q${i}`, 0], negative: [`q${i}`, 1], latent_image: [`q${i}`, 2], denoise: 1 }),
            [`d${i}`]: node('VAEDecodeTripoSplat', { samples: [`s${i}`, 0], vae: ['td', 0], num_gaussians: 524288, seed: 1 }), [`f${i}`]: node('SplatToFile3D', { splat: [`d${i}`, 0], format: 'spz' }), [`splat${i}`]: node('SaveGaussianSplat', { model_3d: [`f${i}`, 0], filename_prefix: `3d/${folder}/splat`, viewport_state: '', width: 1024, height: 1024 })
        })); return g;
    }
    async make(prompt, seeds, folder, { log = () => {}, limit = 1200 } = {}) {
        const { prompt_id } = JSON.parse(await this.call('/prompt', { prompt: this.graph(prompt, seeds, folder), client_id: 'splat-map' })), t = Date.now(); log(`The desktop is working on ${seeds.length} picture${seeds.length > 1 ? 's' : ''} and splat${seeds.length > 1 ? 's' : ''} (job ${prompt_id}).`); return this.collect(prompt_id, seeds.length, { t, limit });
    }
    async collect(id, count, { t = Date.now(), limit = 1200 } = {}) {
        for (;;) {
            const job = JSON.parse(await this.call(`/history/${id}`))[id];
            if (job) {
                if (job.status.status_str !== 'success') throw Error(`The desktop job failed: ${JSON.stringify(job.status.messages).slice(-700)}`); const times = Object.fromEntries(job.status.messages.map(([k, v]) => [k, v.timestamp])), file = async key => { const f = Object.values(job.outputs[key]).flat().find(q => q?.filename); return this.call(`/view?${new URLSearchParams({ filename: f.filename, subfolder: f.subfolder, type: f.type })}`); }, out = [];
                for (let i = 0; i < count; i++) out.push({ picture: await file(`picture${i}`), splat: await file(`splat${i}`) }); return { seconds: (times.execution_success - times.execution_start) / 1000, out };
            }
            if ((Date.now() - t) / 1000 > limit) throw Error(`The desktop is still busy after ${limit} s. Pick the job up later with --job ${id}.`); await wait(2000);
        }
    }
}
