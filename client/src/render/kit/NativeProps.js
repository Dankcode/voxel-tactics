export function usesNativeProp(id, group) {
    return group === 'connected-cover' || (group === 'cover' && id !== 'sandbags') ||
        (group === 'vehicle' && id !== 'container');
}
