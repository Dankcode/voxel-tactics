import { InventoryDrag } from './InventoryDrag.js';
import { PACK, INVENTORY_ITEMS, footprint, packItems, validateInventory, findSpace } from '../../../shared/inventory/Inventory.js';
import { CLASSES, SQUADS } from '../../../shared/content/units.js';
import { WEAPONS } from '../../../shared/content/weapons.js';
import { itemImage } from './ItemArt.js';
import { kitMarkup, kitClick, freshKit, packedKit, unpackKit, kitSoldier } from './KitPanel.js';
import { onBench } from './WorkshopStore.js';
import { spaceOf, fullSpace } from '../../../shared/inventory/Equipment.js';
export function packMarkup(slots, interactive=true, space=PACK, full=space){
    const cells=Array.from({length:full.width*full.height},(_,i)=>{const x=i%full.width,y=Math.floor(i/full.width),gone=x>=space.width||y>=space.height;return `<button class="inv-cell pack-cell${gone?' gone':''}" style="grid-column:${x+1};grid-row:${y+1}" data-cell="${i}" aria-label="${gone?'Taken up by armour':`Pack column ${x+1}, row ${y+1}`}" ${interactive&&!gone?'':'disabled'}></button>`;}).join('');
    const items=slots.map(s=>{const item=INVENTORY_ITEMS[s.itemId],{w,h}=footprint(s);return `<button class="inv-item pack-item" data-pack-id="${s.id}" data-item="${s.itemId}" style="grid-column:${s.x+1}/span ${w};grid-row:${s.y+1}/span ${h}" aria-label="${item.name}" title="${item.name}" ${interactive?'draggable="true"':''}>${itemImage(s.itemId,w,h)}${s.quantity?`<small>${s.quantity}</small>`:''}</button>`;}).join('');
    return `<div class="inv-grid pack-grid" data-storage-grid="1" style="--cols:${full.width};--rows:${full.height}">${cells}${items}</div>`;
}
const PLAYER_WEAPONS = new Set(['blunderbuss', 'handcannon', 'sword', 'repeater', 'longrifle', 'crossbow']);
const itemLine = id => { const { name, text } = INVENTORY_ITEMS[id]; return text ? `${name}. ${text}` : name; };
const catalogItems = () => Object.values(INVENTORY_ITEMS).filter(t => (!t.weaponId || PLAYER_WEAPONS.has(t.weaponId)) && !(t.from && t.category === 'Gear'));

export class InventoryPrep{
    constructor(root,squad,{onChange=null,bench=false}={}){
        if(bench)for(const k of ['render','kitChange','kits','setKits','space','full','refit','soldier','reset','swap','loadout']){const fn=this[k].bind(this);this[k]=(...a)=>onBench(()=>fn(...a));}
        this.root=root;this.onChange=onChange;this.reset(squad);root.addEventListener('click',e=>this.click(e));
        this.drag=new InventoryDrag(root,{
            begin:(el,e)=>{this.select(el,false);const f=footprint(this.selected),r=el.getBoundingClientRect();return {offset:el.dataset.packId?{x:Math.min(f.w-1,Math.floor((e.clientX-r.left)/r.width*f.w)),y:Math.min(f.h-1,Math.floor((e.clientY-r.top)/r.height*f.h))}:{x:0,y:0}};},
            target:(grid,x,y)=>{const f=footprint(this.selected);return {...f,valid:!validateInventory(this.placement(x,y),this.space())};},
            drop:d=>this.place(d.y*this.full().width+d.x)
        });
        this._onKeyDown=e=>{if(!root.isConnected||!root.getClientRects().length||!this.selected||e.key.toLowerCase()!=='r'||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;e.preventDefault();this.rotate();};
        document.addEventListener('keydown',this._onKeyDown);
    }
    dispose(){document.removeEventListener('keydown',this._onKeyDown);}
    placement(x,y){return [...this.packs[this.unit].filter(s=>s.id!==this.selected.id),{...this.selected,x,y}];}
    rotate(){if(!this.selected)return;this.selected.rotated=!this.selected.rotated;const f=footprint(this.selected);if(this.drag.pending)this.drag.rotateOffset(f.w,f.h);else this.render();}
    reset(squad){this.types=Array.isArray(squad)?squad:SQUADS[squad];this.packs=this.types.map(t=>packItems(CLASSES[t].items));this.primary=this.types.map(t=>CLASSES[t].weapons[0]);this.gear=this.types.map(freshKit);this.open='primary';this.unit=0;this.types.forEach((_,i)=>this.refit(i));this.selected=null;this.serial=0;this.render();}
    inventories(){return this.packs.map(p=>p.map(s=>({...s})));}
    primaries(){return this.primary.slice();}
    setPrimaries(list){if(!Array.isArray(list))return;this.primary=this.types.map((t,i)=>CLASSES[t].primaryOptions?.includes(list[i])?list[i]:CLASSES[t].weapons[0]);this.render();}
    soldier(i=this.unit){return kitSoldier(this.types[i],this.primary[i],this.gear[i],this.packs[i]);}
    space(i=this.unit){return spaceOf(this.soldier(i),'backpack');}
    full(i=this.unit){return fullSpace(this.soldier(i),'backpack');}
    refit(i=this.unit){
        const cap=this.space(i),kept=[],left=[];
        for(const s of this.packs[i]){const spot=!validateInventory([...kept,s],cap)?s:findSpace(kept,{...s},cap);if(spot)kept.push(spot);else left.push(INVENTORY_ITEMS[s.itemId].name);}
        this.packs[i]=kept;return left;
    }
    loadout(i=this.unit){return {type:this.types[i],primary:this.primary[i],kit:packedKit(this.types[i],this.gear[i]),pack:this.packs[i].map(s=>({...s}))};}
    swap(i,{type,primary=null,kit=null,pack=null}){
        const put=(list,v)=>list.map((q,k)=>k===i?v:q),C=CLASSES[type];if(!C)return;
        if(i>=this.types.length){this.types=[...this.types,type];this.packs=[...this.packs,[]];this.primary=[...this.primary,null];this.gear=[...this.gear,null];i=this.types.length-1;}
        this.types=put(this.types,type);this.primary=put(this.primary,C.primaryOptions?.includes(primary)?primary:C.weapons[0]);this.gear=put(this.gear,unpackKit(type,kit));this.packs=put(this.packs,pack?structuredClone(pack):packItems(C.items));
        this.unit=i;this.selected=null;this.refit(i);this.render();this.onChange?.();
    }
    drop(i=this.unit){if(this.types.length<2)return;const cut=list=>list.filter((_,k)=>k!==i);this.types=cut(this.types);this.packs=cut(this.packs);this.primary=cut(this.primary);this.gear=cut(this.gear);this.unit=Math.min(this.unit,this.types.length-1);this.selected=null;this.render();this.onChange?.();}
    kits(){return this.types.map((t,i)=>packedKit(t,this.gear[i]));}
    setKits(list){if(!Array.isArray(list))return;this.gear=this.types.map((t,i)=>unpackKit(t,list[i]));this.types.forEach((_,i)=>this.refit(i));this.render();}
    kitChange(target){const state={kit:this.gear[this.unit],primary:this.primary[this.unit],open:this.open,part:this.part};if(!kitClick(target,this.types[this.unit],state))return false;this.primary[this.unit]=state.primary;this.gear[this.unit]=state.kit;this.open=state.open;this.part=state.part;const left=this.refit();this.render();if(left.length){const msg=this.root.querySelector('.pack-message');if(msg)msg.textContent=`No room any more: ${left.join(', ')}`;}this.onChange?.();return true;}
    select(b,render=true){
        const old=this.packs[this.unit].find(s=>s.id===b.dataset.packId);
        if(old&&this.selected?.id===old.id)return;
        this.selected=old?{...old}:{id:`packed-${++this.serial}`,itemId:b.dataset.item,x:0,y:0,rotated:false,...(INVENTORY_ITEMS[b.dataset.item].maxStack?{quantity:Math.min(30,INVENTORY_ITEMS[b.dataset.item].maxStack)}:{}),...(INVENTORY_ITEMS[b.dataset.item].storage?{contents:[]}: {})};
        if(!render)return;
        if(this.root.querySelector('.pack-catalog')){
            for(const el of this.root.querySelectorAll('.pack-catalog [data-item]'))el.classList.toggle('on',el.dataset.item===this.selected.itemId);
            for(const btn of this.root.querySelectorAll('[data-prep="rotate"], [data-prep="remove"]'))btn.disabled=false;
            const msg=this.root.querySelector('.pack-message');
            if(msg)msg.textContent=itemLine(this.selected.itemId);
            return;
        }
        this.render();
    }
    click(e){if(e.target.closest('.kit-trials summary')){kitMarkup.trials=!kitMarkup.trials;return;}if(e.target.closest('.kit,[data-kit-all]')){this.kitChange(e.target);return;}const b=e.target.closest('button');if(!b)return;if(b.dataset.member!==undefined){this.unit=+b.dataset.member;this.selected=null;this.render();}else if(b.dataset.item)this.select(b);else if(b.dataset.cell!==undefined)this.place(+b.dataset.cell);else if(b.dataset.prep==='rotate'&&this.selected){this.rotate();}else if(b.dataset.prep==='remove'&&this.selected){this.packs[this.unit]=this.packs[this.unit].filter(s=>s.id!==this.selected.id);this.selected=null;this.render();this.onChange?.();}}
    place(i){if(!this.selected)return;const wide=this.full().width,slot={...this.selected,x:i%wide,y:Math.floor(i/wide)},next=[...this.packs[this.unit].filter(s=>s.id!==slot.id),slot],why=validateInventory(next,this.space());if(why){this.root.querySelector('.pack-message').textContent=why;return;}this.packs[this.unit]=next;this.selected=null;this.render();this.onChange?.();}
    render(){const card=this.root.closest?.('.menu-card'),scroll=card?.scrollTop||0,kept=['.kit-rows','.kit-detail'].map(q=>this.root.querySelector?.(q)?.scrollTop||0),last=this._open===`${this.unit}:${this.open}`;this._open=`${this.unit}:${this.open}`;this.root.innerHTML=`<div class="prep-members">${this.types.map((t,i)=>`<button data-member="${i}" class="${this.unit===i?'on':''}">${CLASSES[t].name}</button>`).join('')}</div>${kitMarkup(this.types[this.unit],this.primary[this.unit],this.gear[this.unit],this.open,this.part)}<div class="prep-layout">${packMarkup(this.packs[this.unit],true,this.space(),this.full())}<div class="pack-catalog">${catalogItems().map(t=>`<button draggable="true" data-item="${t.id}" class="${this.selected?.itemId===t.id?'on':''}">${itemImage(t.id,1,1)}<span>${t.name}</span></button>`).join('')}</div></div><div class="prep-tools"><button data-prep="rotate" ${this.selected?'':'disabled'}>Rotate</button><button data-prep="remove" ${this.selected?'':'disabled'}>Remove</button><span class="pack-message">${this.selected?itemLine(this.selected.itemId):''}</span></div>`;if(card)card.scrollTop=scroll;['.kit-rows','.kit-detail'].forEach((q,i)=>{const el=this.root.querySelector?.(q);if(el&&(i===0||last))el.scrollTop=kept[i];});}
}
