"""Find rigid kit parts with exact reflected counterparts in the authored geometry."""
import numpy as np


def mirrored_parts(source, slots, bounds, job):
    if job['group'] in ('foliage', 'connected-cover') or job['id'].startswith(('rock','plant','tree','shrub','flowers','sandbag','hay','papers','banner','crystal','debris')):
        return []
    unique, inverse = np.unique(source.round(5), axis=0, return_inverse=True)
    faces = inverse.reshape(-1, 3)
    rules = []
    for slot in set(slots):
        if slot in ('leaves','flowers','needles','cloth','linen','upholstery','soil'):
            continue
        # Weld coincident positions within the slot, so a handle can be treated separately from its door.
        links = {}
        for tri, name in zip(faces, slots):
            if name == slot:
                for v in tri:
                    links.setdefault(v, set()).update(tri)
        lookup = {tuple(unique[v]):v for v in links}
        remaining = set(links)
        while remaining:
            component = [remaining.pop()]
            for v in component:
                new = links[v] & remaining
                remaining.difference_update(new)
                component.extend(new)
            if len(component)<4:
                continue
            indices = np.array(component)
            points = unique[indices]
            for axis in (0,2):
                if np.ptp(points[:,axis]) < 1e-5:
                    continue
                for plane in set([bounds[:,axis].mean(),(points[:,axis].max()+points[:,axis].min())/2]):
                    reflected = points.copy()
                    reflected[:,axis] = 2*plane-points[:,axis]
                    partners = [lookup.get(tuple(p)) for p in reflected.round(5)]
                    if all(v is not None for v in partners):
                        rules.append((axis,indices,np.array(partners)))
    return rules


def constrain_offsets(offsets,rules):
    # Apply orthogonal reflections to displacement vectors. Endpoints on the plane stay on it.
    for _ in range(16):
        before = offsets.copy()
        for axis,left,right in rules:
            sign=np.ones(3)
            sign[axis]=-1
            mean=(offsets[left]+offsets[right]*sign)*.5
            offsets[left]=mean
            offsets[right]=mean*sign
        if np.max(np.abs(offsets-before))<1e-8:
            break
    return offsets
