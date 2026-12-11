import { InventoryDrag } from './InventoryDrag.js';
import { PACK, INVENTORY_ITEMS, footprint, packItems, validateInventory } from '../../../shared/inventory/Inventory.js';
import { CLASSES, SQUADS } from '../../../shared/content/units.js';
import { WEAPONS } from '../../../shared/content/weapons.js';
const packLabels={fire_flask:'Fire',frost_flask:'Frost',water_flask:'Water',gale_flask:'Flash',powder_bomb:'Frag',smoke_pot:'Smoke',breach_charge:'Breach',medkit:'Med kit'};
export function packMarkup(slots, interactive=true){
    return `<div class="pack-grid" data-storage-grid="1" style="--cols:${PACK.width};--rows:${PACK.height}">${Array.from({length:30},(_,i)=>`<button class="pack-cell" style="grid-column:${i%6+1};grid-row:${Math.floor(i/6)+1}" data-cell="${i}" aria-label="Pack column ${i%6+1}, row ${Math.floor(i/6)+1}" ${interactive?'':'disabled'}></button>`).join('')}${slots.map(s=>{const item=INVENTORY_ITEMS[s.itemId],{w,h}=footprint(s);return `<button class="pack-item ${item.category.toLowerCase()}" data-pack-id="${s.id}" data-item="${s.itemId}" style="grid-column:${s.x+1}/span ${w};grid-row:${s.y+1}/span ${h}" aria-label="${item.name}" title="${item.name} · ${w}×${h} · ${s.quantity?`${s.quantity} rounds`:item.ap!==undefined?`${item.ap} AP`:`${item.weight} kg`}" ${interactive?'draggable="true"':''}><b>${packLabels[s.itemId]||item.short||item.name}</b><small>${w}×${h} · ${s.quantity?`${s.quantity} rounds`:item.ap!==undefined?`${item.ap} AP`:`${item.weight} kg`}</small></button>`;}).join('')}</div>`;
}
const PLAYER_WEAPONS = new Set(Object.values(CLASSES).flatMap(c => c.weapons || []));
const catalogItems = () => Object.values(INVENTORY_ITEMS).filter(t => !t.weaponId || PLAYER_WEAPONS.has(t.weaponId));

export class InventoryPrep{
    constructor(root,squad,{onChange=null}={}){
        this.root=root;this.onChange=onChange;this.reset(squad);root.addEventListener('click',e=>this.click(e));
        this.drag=new InventoryDrag(root,{
            begin:(el,e)=>{this.select(el,false);const f=footprint(this.selected),r=el.getBoundingClientRect();return {offset:el.dataset.packId?{x:Math.min(f.w-1,Math.floor((e.clientX-r.left)/r.width*f.w)),y:Math.min(f.h-1,Math.floor((e.clientY-r.top)/r.height*f.h))}:{x:0,y:0}};},
            target:(grid,x,y)=>{const f=footprint(this.selected);return {...f,valid:!validateInventory(this.placement(x,y))};},
            drop:d=>this.place(d.y*6+d.x)
        });
        this._onKeyDown=e=>{if(!root.isConnected||!root.getClientRects().length||!this.selected||e.key.toLowerCase()!=='r'||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;e.preventDefault();this.rotate();};
        document.addEventListener('keydown',this._onKeyDown);
    }
    dispose(){document.removeEventListener('keydown',this._onKeyDown);}
    placement(x,y){return [...this.packs[this.unit].filter(s=>s.id!==this.selected.id),{...this.selected,x,y}];}
    rotate(){if(!this.selected)return;this.selected.rotated=!this.selected.rotated;const f=footprint(this.selected);if(this.drag.pending)this.drag.rotateOffset(f.w,f.h);else this.render();}
    reset(squad){this.types=Array.isArray(squad)?squad:SQUADS[squad];this.packs=this.types.map(t=>packItems(CLASSES[t].items));this.primary=this.types.map(t=>CLASSES[t].weapons[0]);this.unit=0;this.selected=null;this.serial=0;this.render();}
    inventories(){return this.packs.map(p=>p.map(s=>({...s})));}
    primaries(){return this.primary.slice();}
    setPrimaries(list){if(!Array.isArray(list))return;this.primary=this.types.map((t,i)=>CLASSES[t].primaryOptions?.includes(list[i])?list[i]:CLASSES[t].weapons[0]);this.render();}
    weaponRow(){const t=this.types[this.unit],opts=CLASSES[t].primaryOptions||[CLASSES[t].weapons[0]];return `<div class="prep-weapons" role="group" aria-label="Primary weapon"><span>Primary weapon</span>${opts.map(id=>{const w=WEAPONS[id];return `<button data-primary="${id}" class="${this.primary[this.unit]===id?'on':''}" title="${w.name} · ${w.caliber||''} · range ${w.range} · ${w.ammo} rounds">${w.name}<small>${w.caliber||''} · ${w.range}m</small></button>`;}).join('')}</div>`;}
    select(b,render=true){
        const old=this.packs[this.unit].find(s=>s.id===b.dataset.packId);
        if(old&&this.selected?.id===old.id)return;
        this.selected=old?{...old}:{id:`packed-${++this.serial}`,itemId:b.dataset.item,x:0,y:0,rotated:false,...(INVENTORY_ITEMS[b.dataset.item].maxStack?{quantity:Math.min(30,INVENTORY_ITEMS[b.dataset.item].maxStack)}:{}),...(INVENTORY_ITEMS[b.dataset.item].storage?{contents:[]}: {})};
        if(!render)return;
        if(this.root.querySelector('.pack-catalog')){
            for(const el of this.root.querySelectorAll('.pack-catalog [data-item]'))el.classList.toggle('on',el.dataset.item===this.selected.itemId);
            for(const btn of this.root.querySelectorAll('[data-prep="rotate"], [data-prep="remove"]'))btn.disabled=false;
            const msg=this.root.querySelector('.pack-message');
            if(msg)msg.textContent=`Place ${INVENTORY_ITEMS[this.selected.itemId].name} (${footprint(this.selected).w}×${footprint(this.selected).h}) in an empty cell.`;
            return;
        }
        this.render();
    }
    click(e){const b=e.target.closest('button');if(!b)return;if(b.dataset.primary){this.primary[this.unit]=b.dataset.primary;this.render();this.onChange?.();return;}if(b.dataset.member!==undefined){this.unit=+b.dataset.member;this.selected=null;this.render();}else if(b.dataset.item)this.select(b);else if(b.dataset.cell!==undefined)this.place(+b.dataset.cell);else if(b.dataset.prep==='rotate'&&this.selected){this.rotate();}else if(b.dataset.prep==='remove'&&this.selected){this.packs[this.unit]=this.packs[this.unit].filter(s=>s.id!==this.selected.id);this.selected=null;this.render();this.onChange?.();}}
    place(i){if(!this.selected)return;const slot={...this.selected,x:i%6,y:Math.floor(i/6)},next=[...this.packs[this.unit].filter(s=>s.id!==slot.id),slot],why=validateInventory(next);if(why){this.root.querySelector('.pack-message').textContent=why;return;}this.packs[this.unit]=next;this.selected=null;this.render();this.onChange?.();}
    render(){const card=this.root.closest?.('.menu-card'),scroll=card?.scrollTop||0;this.root.innerHTML=`<h3>Prepare equipment <small>6 × 5 pack per soldier</small></h3><div class="prep-members">${this.types.map((t,i)=>`<button data-member="${i}" class="${this.unit===i?'on':''}">${i+1} · ${CLASSES[t].name}</button>`).join('')}</div>${this.weaponRow()}<div class="prep-layout">${packMarkup(this.packs[this.unit])}<div class="pack-catalog">${catalogItems().map(t=>`<button draggable="true" data-item="${t.id}" class="${this.selected?.itemId===t.id?'on':''}">${t.name}<small>${t.category} · ${t.width}×${t.height}</small></button>`).join('')}</div></div><div class="prep-tools"><button data-prep="rotate" ${this.selected?'':'disabled'}>Rotate R ↻</button><button data-prep="remove" ${this.selected?'':'disabled'}>Remove item</button><span class="pack-message">${this.selected?`Place ${INVENTORY_ITEMS[this.selected.itemId].name} (${footprint(this.selected).w}×${footprint(this.selected).h}) in an empty cell.`:'Click or drag an item, then choose a cell. Select packed items to move or rotate.'}</span></div>`;if(card)card.scrollTop=scroll;}
}
