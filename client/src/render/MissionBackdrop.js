import * as THREE from 'three';

export const BACKDROP_ASSETS = Object.freeze({
    urban: '/assets/backgrounds/urban.webp',
    industrial: '/assets/backgrounds/industrial.webp',
    suburb: '/assets/backgrounds/suburb.webp',
    waterfront: '/assets/backgrounds/waterfront.webp',
    alpine: '/assets/backgrounds/alpine.webp',
    historic: '/assets/backgrounds/historic.webp',
    underground: '/assets/backgrounds/underground.webp'
});

const FAMILY_TO_ASSET = Object.freeze({
    downtown: 'urban',
    highway_overpass: 'urban',
    industrial: 'industrial',
    highway_viaduct: 'industrial',
    suburb: 'suburb',
    hillside_avenue: 'suburb',
    harbor: 'waterfront',
    canal_district: 'waterfront',
    winter_outpost: 'alpine',
    tunnel_pass: 'alpine',
    old_quarter: 'historic',
    sewer_works: 'underground',
    metro_line: 'underground',
    prison: 'industrial',
    prison_complex: 'industrial',
    skyscraper_rooftop: 'urban'
});

const THEME_TO_FAMILY = Object.freeze({
    Downtown: 'downtown',
    Industrial: 'industrial',
    Prison: 'prison_complex',
    Waterfront: 'harbor',
    Highrise: 'skyscraper_rooftop',
    Alpine: 'winter_outpost',
    Historic: 'old_quarter',
    Overpass: 'highway_overpass',
    Metro: 'metro_line',
    Transit: 'metro_line',
    Suburbs: 'suburb',
    Canal: 'canal_district',
    Hillside: 'hillside_avenue',
    Sewer: 'sewer_works',
    Tunnel: 'tunnel_pass'
});

export function backdropAssetFor(backdrop = null) {
    const family = backdrop?.family || THEME_TO_FAMILY[backdrop?.theme] || 'downtown';
    const key = FAMILY_TO_ASSET[family] || 'urban';
    return { key, url: BACKDROP_ASSETS[key], family };
}

export function missionBackdrop(w, d, id, backdrop = null) {
    void w;
    void d;
    void id;
    const asset = backdropAssetFor(backdrop);
    const group = new THREE.Group();
    group.userData.noAO = true;
    group.userData.backgroundAsset = asset;
    group.userData.stats = { meshes: 0, textures: 0, family: asset.family, asset: asset.key };
    group.userData.dispose = () => {};
    return group;
}
