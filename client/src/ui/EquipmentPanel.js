import { GEAR } from '../../../shared/content/gear.js';
import { THROWABLES } from '../../../shared/content/weapons.js';
import { STATUS_DEFS } from '../../../shared/elements/Elements.js';
import { armOf } from '../../../shared/battle/FireControl.js';
import { carryWeight, carryLimit, loadPenalty, storageOf, reserveAmmo, inventoryMove } from '../../../shared/inventory/Equipment.js';
import { INVENTORY_ITEMS, footprint } from '../../../shared/inventory/Inventory.js';
import { InventoryDrag } from './InventoryDrag.js';
import { BODY_BOX, BODY_LINES, BODY_SHAPES } from './BodyShapes.js';
import { gearArt, itemImage, weaponArt } from './ItemArt.js';
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const names={head:'Head',torso:'Torso',armL:'Left arm',armR:'Right arm',legs:'Legs'};
const labels={head:[152,36,'start'],torso:[120,126,'middle'],armR:[14,196,'middle'],armL:[226,196,'middle'],legs:[120,360,'middle']};
export function bodyFigure(u){
    const [w,h]=BODY_BOX;
    const parts=Object.entries(BODY_SHAPES).map(([key,d])=>{const p=u.parts[key],state=p.disabled?'lost':p.hp<p.max?'hurt':'';return `<g class="${state}" style="--loss:${(1-p.hp/p.max).toFixed(2)}"><title>${names[key]} ${p.hp}/${p.max}</title><path d="${d}"/></g>`;}).join('');
    const numbers=Object.entries(labels).map(([key,[x,y,anchor]])=>{const p=u.parts[key];return `<text class="${p.disabled||p.hp<p.max?'low':''}" x="${x}" y="${y}" text-anchor="${anchor}">${p.hp}</text>`;}).join('');
    return `<svg class="inv-body" viewBox="0 0 ${w} ${h}" role="img" aria-label="${Object.keys(names).map(k=>`${names[k]} ${u.parts[k].hp} of ${u.parts[k].max}`).join(', ')}">${parts}<path class="lines" d="${BODY_LINES}"/>${numbers}</svg>`;
}
export class EquipmentPanel{
    constructor(root,game){this.root=root;this.game=game;this.open=false;this.nested=null;this.selected=null;
        root.addEventListener('click',e=>this.click(e));
        root.addEventListener('dblclick',e=>{const el=e.target.closest('[data-cargo]');if(!el)return;e.preventDefault();this.openCargo(el.dataset.path,el.dataset.cargo);});
        this.drag=new InventoryDrag(root,{
            begin:(el,e)=>{this.select(el);const rect=el.getBoundingClientRect(),slot=this.selectedSlot(),f=footprint(slot);return {offset:{x:Math.min(f.w-1,Math.floor((e.clientX-rect.left)/rect.width*f.w)),y:Math.min(f.h-1,Math.floor((e.clientY-rect.top)/rect.height*f.h))}};},
            target:(grid,x,y)=>{const slot=this.selectedSlot();if(!slot)return null;const f=footprint({...slot,rotated:this.selected.rotated}),intent=this.moveIntent(grid.dataset.path,x,y);return {...f,path:grid.dataset.path,valid:!inventoryMove(this.game.selectedUnit(),intent)};},
            drop:d=>this.placeAt(d.path,d.x,d.y)
        });
    }
    toggle(){this.drag.cancel();this.open=!this.open;this.selected=null;this.nested=null;if(this.open){this.game.hud.hidePanel();this.game.hud.el('.options').classList.add('hidden');if(this.game.mode.kind!=='move')this.game.setMode({kind:'move'});}this.render();}
    select(el){if(this.selected?.id===el.dataset.cargo&&this.selected.path===el.dataset.path)return;this.selected={id:el.dataset.cargo,path:el.dataset.path,rotated:el.dataset.rotated==='true'};}
    selectedSlot(){return this.selected&&storageOf(this.game.selectedUnit(),this.selected.path)?.slots.find(s=>s.id===this.selected.id);}
    moveIntent(to,x,y){return {type:'inventoryMove',itemId:this.selected.id,from:this.selected.path,to,x,y,rotated:this.selected.rotated};}
    rotate(){if(!this.selected)return;this.selected.rotated=!this.selected.rotated;const slot=this.selectedSlot();if(this.drag.pending&&slot){const f=footprint({...slot,rotated:this.selected.rotated});this.drag.rotateOffset(f.w,f.h);}else this.render();}
    async placeAt(path,x,y){if(!this.selected)return;const r=await this.game.intent(this.moveIntent(path,x,y));if(r.ok)this.selected=null;this.render();}
    place(el){return this.placeAt(el.dataset.path,Number(el.dataset.x),Number(el.dataset.y));}
    openCargo(path,id){const u=this.game.selectedUnit(),c=storageOf(u,path),s=c?.slots.find(s=>s.id===id);if(!s)return;const item=INVENTORY_ITEMS[s.itemId];if(item.storage){this.nested={path:`${path}/${id}`,id:s.id,name:item.name};this.render();}else if(THROWABLES[s.itemId]){this.game.setMode({kind:THROWABLES[s.itemId].kind==='gadget'?'gadget':THROWABLES[s.itemId].placed?'breach':'throw',itemId:s.itemId,cargo:{path,id}});this.open=false;this.game.hud.refresh();if(THROWABLES[s.itemId].placed)this.game.hud.showBreachPanel();}}
    async click(e){
        e.stopPropagation();const a=e.target.closest('[data-eq]'),cargo=e.target.closest('[data-cargo]'),cell=e.target.closest('[data-grid]');
        if(cargo){this.select(cargo);this.render();return;}if(cell){await this.place(cell);return;}if(!a)return;
        const u=this.game.selectedUnit();switch(a.dataset.eq){
            case 'close':this.toggle();return;case 'nestedClose':this.nested=null;break;
            case 'rotate':this.rotate();return;
            case 'open':if(this.selected)this.openCargo(this.selected.path,this.selected.id);return;
            case 'equip':if(this.selected){const r=await this.game.intent({type:'equipCargo',from:this.selected.path,itemId:this.selected.id});if(r.ok)this.selected=null;}break;
        }this.render(u);
    }
    grid(u,path,label){const c=storageOf(u,path);if(!c||!c.capacity.height)return '';const {width:w,height:h}=c.capacity;
        const cells=Array.from({length:w*h},(_,i)=>`<button class="inv-cell" data-grid="1" data-path="${esc(path)}" data-x="${i%w}" data-y="${Math.floor(i/w)}" style="grid-column:${i%w+1};grid-row:${Math.floor(i/w)+1}" aria-label="${esc(label)} column ${i%w+1} row ${Math.floor(i/w)+1}"></button>`).join('');
        const items=c.slots.map(s=>{const it=INVENTORY_ITEMS[s.itemId],f=footprint(s);return `<button draggable="false" class="inv-item ${this.selected?.id===s.id?'selected':''}" data-cargo="${s.id}" data-path="${esc(path)}" data-rotated="${s.rotated}" style="grid-column:${s.x+1}/span ${f.w};grid-row:${s.y+1}/span ${f.h}" aria-label="${esc(it.name)}${s.quantity?` ${s.quantity} rounds`:''}" title="${esc(it.name)}">${itemImage(s.itemId,f.w,f.h)}${s.quantity?`<small>${s.quantity}</small>`:''}</button>`;}).join('');
        return `<section class="inv-store"><p>${esc(label)}</p><div class="inv-grid" data-storage-grid="1" data-path="${esc(path)}" style="--cols:${w};--rows:${h}">${cells}${items}</div></section>`;
    }
    chosen(){const slot=this.selectedSlot(),it=slot&&INVENTORY_ITEMS[slot.itemId];if(!it)return '';
        const use=it.storage?'Open':THROWABLES[slot.itemId]?'Use':'',equip=it.slot||it.weaponId;
        return `<b>${esc(it.name)}</b><button data-eq="rotate">Rotate</button>${use?`<button data-eq="open">${use}</button>`:''}${equip?'<button data-eq="equip">Equip</button>':''}`;
    }
    render(u=this.game.selectedUnit()){
        this.root.classList.toggle('hidden',!this.open||!u);this.game.hud.root.classList.toggle('inventory-open',this.open);this.game.hud.tutorial?.applyRestrictions?.();if(!this.open||!u)return;
        if(this.unitId!==u.id){this.unitId=u.id;this.selected=null;this.nested=null;}
        if(this.drag.active)return;
        if(this.selected&&!this.selectedSlot())this.selected=null;
        const scroll=this.root.querySelector('.inv-sheet')?.scrollTop||0,w=armOf(u,u.weapon),gear=u.equipment;
        const effects=[...u.statuses.map(s=>`${STATUS_DEFS[s.id]?.name||s.id} ${s.rounds}`),...Object.entries(u.buffs).filter(([,v])=>v).map(([name])=>name)];
        const worn=['helmet','armor','legs'].filter(k=>GEAR[gear[k]]).map(k=>`<figure>${gearArt(gear[k])}<figcaption>${esc(GEAR[gear[k]].name)}</figcaption></figure>`).join('');
        const html=`<div class="inv-sheet" role="dialog" aria-label="Inventory"><button class="inv-close close-loadout" data-eq="close" aria-label="Close inventory">✕</button><div class="inv-soldier"><h2>${esc(u.name)}</h2>${bodyFigure(u)}<p><span><b>${u.hp}</b>/${u.maxHp} HP</span><span class="${loadPenalty(u)>.2?'heavy':''}"><b>${carryWeight(u).toFixed(1)}</b> of ${carryLimit(u)} kg</span></p>${effects.length?`<p class="inv-effects">${effects.map(esc).join(', ')}</p>`:''}</div><div class="inv-gear"><div class="inv-worn">${w?`<figure class="inv-weapon">${weaponArt(u.weapon)}<figcaption>${esc(w.name)}${w.ammo?`<span><b>${u.ammo[u.weapon]}</b> / ${reserveAmmo(u,w)}</span>`:''}</figcaption></figure>`:''}${worn}</div><div class="inv-stores"><div>${this.grid(u,'rig',GEAR[gear.rig].name)}${this.grid(u,'pockets','Pockets')}</div>${this.grid(u,'backpack',GEAR[gear.backpack].name)}${this.nested&&storageOf(u,this.nested.path)?`<div class="inv-nested"><button data-eq="nestedClose" aria-label="Close ${esc(this.nested.name)}">✕</button>${this.grid(u,this.nested.path,this.nested.name)}</div>`:''}</div><div class="inv-chosen">${this.chosen()}</div></div></div>`;
        if(this._html===html)return;
        this._html=html;this.root.innerHTML=html;
        this.root.querySelector('.inv-sheet').scrollTop=scroll;
    }
}
