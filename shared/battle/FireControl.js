import { CALIBERS } from '../content/calibers.js';
import { B } from '../content/balance.js';
import { FITTINGS, applyStats } from '../content/workshop.js';
import { WEAPONS } from '../content/weapons.js';
import { KEYSTONES } from '../content/jewels.js';
import { perksOf } from './Perks.js';
import { modsOf } from './Jewels.js';

export const FIRE_MODES=Object.freeze({single:1,burst:3,auto:5});
export const FIRE_MODE_SPREAD=Object.freeze({single:0.72,burst:1.15,auto:1.65});
export function fireModes(w){return w.fireModes||['single'];}
export function fireMode(u,w,requested){return fireModes(w).includes(requested)?requested:fireModes(w).includes(u.fireModes?.[w.id])?u.fireModes[w.id]:w.defaultMode||'single';}
export function roundsFor(u,w,requested){return Math.min(u.ammo[w.id]||0,FIRE_MODES[fireMode(u,w,requested)]);}
const BUILT_WEAPONS=new WeakSet();
const kitBuilds=new WeakMap();
export function weaponBuild(u,w){
    if(!w||BUILT_WEAPONS.has(w))return w;
    const mods=u?.attachments?.[w.id]||{},plain=!mods.scope&&!mods.barrel,perks=u?.kit?perksOf(u):null;
    if(perks&&plain){
        if(!kitBuilds.has(perks))kitBuilds.set(perks,new Map());
        const made=kitBuilds.get(perks).get(w.id);if(made)return made;
    }
    const scope=w.scoped||mods.scope;
    const scopeMult=!w.scoped&&mods.scope?0.6:1;
    const barrelRecoil=mods.barrel?0.85:1;
    const recoil=w.recoil?{climb:(w.recoil.climb||0)*barrelRecoil,drift:(w.recoil.drift||0)*barrelRecoil,bloom:(w.recoil.bloom||0)*barrelRecoil,heat:w.recoil.heat??0.5}:undefined;
    const base=w.kind==='melee'?{...w}:{...w,spread:w.spread*scopeMult*(mods.barrel?0.8:1),range:w.range*(mods.barrel?1.25:1),maxRange:w.maxRange*(mods.barrel?1.2:1),velocity:(w.velocity||0)*(mods.barrel?1.1:1),...(mods.barrel?{minRangeMult:Math.min(0.95,(w.minRangeMult??((w.pellets||1)>1?0.45:0.65))+0.1)}:{}),...(recoil?{recoil}:{}),scoped:!!scope};
    const parts=u?.kit?Object.entries(u.kit.fits||{}).filter(([k])=>k.startsWith(`${w.id}.`)).map(([,id])=>FITTINGS[id]?.stats).filter(Boolean):[];
    if(u?.kit){
        const stone=KEYSTONES[u.kit.keystone]?.stats,mods=modsOf(u,'gun',w.id);if(stone)parts.push(stone);
        if(mods&&(mods.bullet!==1||mods.loud!==1))parts.push({mul:{damage:mods.bullet,noise:mods.loud}});
    }
    const quicker=w.kind==='ballistic'?perksOf(u).reload:0,built=parts.length||quicker?{...applyStats(base,...parts)}:base;
    if(built!==base){
        built.ap=Math.max(1,built.ap);
        for(const k of ['pierce','weight'])if(built[k]!=null)built[k]=Math.max(k==='weight'?0.2:0,built[k]);
        if(built.ammo)built.ammo=Math.max(1,Math.round(built.ammo));
        if(built.slug&&built.pellets>1){built.damage*=built.pellets;built.pellets=1;built.projectiles=1;built.energy=6;}
        if(w.kind==='ballistic')built.reloadAp=Math.max(0,(built.reloadAp||0)+quicker);
    }
    BUILT_WEAPONS.add(built);
    if(perks&&plain)kitBuilds.get(perks).set(w.id,built);
    return built;
}
export function reachSpread(w,distance,still=false){
    let k=still?w.still||1:1;
    for(const n of w.near||[])if(distance<=n.within)k*=n.k;
    for(const f of w.far||[])if(distance>=f.beyond)k*=f.k;
    return k;
}
export const armOf=(u,id)=>weaponBuild(u,WEAPONS[id]);

export function shotRange(w) {
    return w?.softRange ? Infinity : w?.maxRange ?? 40;
}

export function traceDistance(w, store) {
    const limit = shotRange(w);
    return Number.isFinite(limit) ? limit : Math.hypot(store.width, store.depth, store.height) + 2;
}

export const SHOVE=Object.freeze({close:4,near:7});
export function shotPush(w,distance){
    if(w.blast?.knockback)return w.blast.knockback;
    if(!w.knockback)return 0;
    if(w.id==='anti_materiel')return w.knockback;
    return (w.pellets||1)>1&&distance<=SHOVE.close?w.knockback+1:distance<=SHOVE.near?w.knockback:0;
}

export function projectileDamage(w,distance,index=0){
    const pellets=w.pellets||1;
    const bulletBase=w.shellDamage??((w.damage??0)*pellets);
    const gunMult=w.damageMult??1;
    const range=w.range||18, maxRange=Math.max(range+1,w.maxRange||range*1.8);
    const minMult=w.minRangeMult??(pellets>1?0.45:0.65);
    const over=distance<=range?0:Math.min(1,(distance-range)/(maxRange-range));
    const tail = w.softRange ? Math.max(0, distance - maxRange) / maxRange : 0;
    const total=Math.max(pellets,Math.round(bulletBase*gunMult*(1-(1-minMult)*over)/(1+tail)));
    return Math.floor((index%pellets+1)*total/pellets)-Math.floor((index%pellets)*total/pellets);
}

export function bulletDamageSummary(w,distance,{rounds=1,suppress=false,armor=0,headMult=1,flankMult=1}={}){
    const pellets=w.pellets||1;
    const dmgK=suppress?0.5:1;
    const effArmor=Math.max(0,armor-(w.pierce||0));
    const minShare=B.armorMinDamage||0;
    let perRound=0, netPerRound=0;
    for(let i=0;i<pellets;i++){
        const base=projectileDamage(w,distance,i)*dmgK;
        perRound+=base;
        const raw=Math.round(base*headMult*flankMult);
        if(raw>0) netPerRound+=Math.max(0,raw-effArmor,Math.ceil(raw*minShare));
    }
    perRound=Math.round(perRound);
    return {
        caliberId:w.caliber||null,
        caliberName:w.caliber?CALIBERS[w.caliber]?.name||w.caliber:null,
        perRound,
        ...(pellets>1?{perPellet:+(perRound/pellets).toFixed(2)}:{}),
        netPerRound,
        salvoMax:perRound*rounds,
        netSalvoMax:netPerRound*rounds,
        rounds,
        pellets,
        pierce:w.pierce||0,
        gunMult:w.damageMult??1
    };
}
