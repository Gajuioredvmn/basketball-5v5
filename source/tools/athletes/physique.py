"""Blender 4.3, invoked by physique.mjs. Work in metres in the athlete's bind pose.

Keep the mechanical landmarks, existing weights and UV borders.
Add a cross-section between successive rows at the knee and upper calf.
Use a denser temporary sculpt to bake soft, continuous normals into the game
mesh. The sculpt follows the actual clavicle, elbow and knee of each rig.
"""
import json
from pathlib import Path
import sys

import bpy
import bmesh
import numpy as np
from mathutils.bvhtree import BVHTree

folder = Path(sys.argv[sys.argv.index('--') + 1])
# Y up -> Z up, positive determinant.
basis = np.array(((1, 0, 0), (0, 0, 1), (0, -1, 0)), dtype=float)


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0., 1.)
    return t*t*(3 - 2*t)


def bell(x, m, width):
    return np.exp(-((x-m)/width)**2)


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-8)


def anatomy(meta, P, kit, region):
    """Normal displacements in the moving frame of each long bone."""
    k = meta['h']/2.14
    mass, curl, push, drive = meta['build']
    jp = np.asarray(meta['jp'])
    p = P/k
    sign = np.where(p[:, 0] > 0, 1., -1.)
    side = (sign < 0).astype(int)
    shoulder, elbow, wrist = [jp[n+4*side]/k for n in (7, 8, 9)]
    u = elbow-shoulder
    v = wrist-elbow
    x = p-elbow
    dot = lambda a, b: np.sum(a*b, axis=1)
    s = dot(x, u)/dot(u, u)
    t = dot(x, v)/dot(v, v)
    # Blend axes across the joint. Do not introduce a seam on the
    # antecubital fold where upper arm, radius and ulna meet.
    f = ramp(-.21, .22, s)
    axis = unit(u+(v-u)*f[:, None])
    along = (1-f)*s + f*t
    right = unit(np.cross((0, 0, 1), axis))
    front = np.cross(axis, right)
    radius = unit(x-dot(x, axis)[:, None]*axis)
    outer = sign*dot(right, radius)
    face = dot(front, radius)
    fore = np.maximum(face, 0)
    rear = np.maximum(-face, 0)
    out = np.maximum(0, outer)
    # A rounded lateral deltoid, with separate anterior/posterior planes.
    # The insertion is lower on the outside of the humerus.
    cap = bell(along, -.79 + .076*outer, .282)
    lift = (1.9 + 2.8*mass)*cap*out**1.7
    lift += (1.6 + mass)*bell(along, -.815, .206)*(fore**3 + .95*rear**3)
    lift -= (1.4 + .9*mass)*bell(along, -.59+.103*outer, .125)*abs(face)**1.5
    lift -= 1.15*cap*bell(outer, .68, .158)*fore
    # Triceps long head runs to the olecranon. Brachialis is exposed
    # between the two heads near the lateral elbow.
    lift += (1.75+2.9*curl)*bell(along, -.448, .202)*fore**3
    lift += (1.75+2.8*push)*bell(along, -.52+.18*outer, .242)*rear**2
    lift += (.9+1.1*curl)*bell(along, -.288, .167)*out**3
    lift -= 1.55*bell(along, -.355, .195)*bell(face, .45, .20)*out
    lift -= 1.30*bell(along, -.145, .12)*rear**4
    # Preserve the bony tip and the hollow anteriorly. The long ridge
    # of the brachioradialis winds towards the thumb rather than forming
    # an annular ridge just past the elbow.
    lift += 1.65*bell(along, .012, .073)*rear**4
    lift -= 1.45*bell(along, -.047, .091)*fore**3
    lift += (2.4+2.0*drive)*bell(along, .174, .217)*bell(face, .31+.70*along, .41)*out
    lift += (1.4+1.35*push)*bell(along, .245, .223)*np.maximum(0, -outer)**2
    lift += (1.0+1.2*mass)*bell(along, .285, .246)*bell(face, -.42+.53*along, .40)*out
    lift -= .91*bell(along, .29, .21)*bell(face, -.02+.52*along, .16)*out
    # The collar follows the scapula. Fade before the underarm, not
    # across the whole shoulder. Lock the wrist/tape, hand and clavicle.
    arm = (region == 1) & (kit[:, 0] == 64) & (kit[:, 1] == 0)
    skin = ramp(112., 247., kit[:, 3].astype(float))
    guard = ramp(-1.204, -.986, along)*(1-ramp(.50, .71, along))
    guard *= ramp(-.048, .026, np.abs(p[:, 0])-np.abs(shoulder[:, 0]))
    guard *= ramp(.094, .157, np.linalg.norm(p-wrist, axis=-1))
    guard *= ramp(-1.01, -.40, outer) + (1-ramp(-1.01, -.40, outer))*ramp(-.65, -.30, along)
    arm_weight = guard*skin*arm
    # The kneecap and tibial crest sit on the front of the shin.
    # Highlight the medial teardrop and stagger the two calf heads.
    hip, knee, ankle = [jp[n+4*side]/k for n in (14, 15, 16)]
    y = p[:, 1]-knee[:, 1]
    scale = np.where(y>0, hip[:, 1]-knee[:, 1], knee[:, 1]-ankle[:, 1])
    z = -y/scale
    centre = knee+np.where((z<0)[:, None], knee-hip, ankle-knee)*z[:, None]
    dx = (p[:, 0]-centre[:, 0])*sign
    dz = p[:, 2]-centre[:, 2]+.028*bell(z, .34, .255)
    r = np.maximum(.004, np.hypot(dx, dz))
    lat, ant = dx/r, dz/r
    rear, front = np.maximum(-ant, 0), np.maximum(ant, 0)
    knee_cap = bell(z, -.005, .078)*bell(dx, 0, .037)*front**2
    form = 2.8*knee_cap + 1.66*bell(z, .104, .098)*bell(dx, 0, .022)*front
    form -= 1.88*bell(z, .035, .099)*bell(np.abs(dx), .039, .017)*front
    form += (2.25+2.95*mass)*bell(z, -.183, .105)*bell(lat, -.63, .34)*front
    form += (2.0+1.85*curl)*bell(z, -.258, .171)*bell(lat, .80, .42)*front
    form += (2.5+2.45*push)*bell(z, .316, .161)*bell(lat, -.52, .41)*rear
    form += (1.9+2.3*drive)*bell(z, .258, .148)*bell(lat, .55, .49)*rear
    form -= 1.47*bell(z, .236, .13)*bell(lat, -.014, .208)*rear
    form -= 1.36*bell(z, .018, .091)*rear**3
    form += 1.50*bell(z, .20, .17)*bell(lat, .245, .25)*front**3
    leg = (region == 2) & (kit[:, 0] == 64)
    leg_weight = leg*ramp(-.34, -.19, z)*(1-ramp(.315, .441, z))
    return arm_weight, leg_weight, lift, form


def calves(meta, P):
    """Round the knee and calf on the extra loops between the weight rings.

    Fit a cubic to each meridian in Y. Preserve the upper border under
    the shorts, the lower border under the sock and the planar sections.
    """
    for ids in map(np.asarray,meta['legs']):
        row=P[ids[::2]]
        y=row[:,:,1].mean(axis=1)
        if not np.all(np.diff(y)<0):
            raise ValueError('Inverted calf rows')
        # Soften the step at the head of the calf and around the knee,
        # keeping the patella and both garment interfaces anchored.
        src=row.copy()
        for i,w in enumerate([0., .12, .15, .20, .26, .38, .55, 0.]):
            if not w:continue
            t=(y[i]-y[i-1])/(y[i+1]-y[i-1])
            target=src[i-1]+t*(src[i+1]-src[i-1])
            row[i]+=w*(target-row[i])
        row[:,:,1]=y[:,None]
        slope=np.gradient(row, y, axis=0)
        step=np.diff(y)[:,None,None]
        P[ids[::2]]=row
        P[ids[1::2]]=.5*(row[:-1]+row[1:])+.125*step*(slope[:-1]-slope[1:])


def cuffs(meta, P, tri):
    """Fit each turned sock to its own shin instead of assuming concentric tubes.

    Keep the ribbing and heel locked. Round the last 40 mm over the top of
    the calf. The open inner end of the roll terminates just inside the skin.
    The shin and cuff share the same rigid weights here, even at full flexion.
    """
    k = meta['h']/2.14
    cuff = np.zeros(len(P))
    for label, (start, count) in meta['parts'].items():
        if not label.endswith('ribbed sock'):
            continue
        if count != 2*32*17:
            raise ValueError('Check sock cut on '+meta['id'])
        strips = [set(f.flatten()) for f in tri[start:start+count].reshape(-1,64,3)]
        rows = [strips[0]-strips[1]]
        rows.extend(a & b for a,b in zip(strips, strips[1:]))
        rows.append(strips[-1]-strips[-2])
        x = P[list(rows[-1]),0].mean()
        shin = next(ids for ids in map(np.array,meta['legs']) if x*P[ids[-1],0].mean()>0)
        rings = P[shin]
        def ring_at(y):
            # Interpolate the calf at the actual height of this cuff.
            j = min(len(shin)-2, np.count_nonzero(rings[:,0,1] > y)-1)
            a,b = rings[j:j+2]
            t = (y-a[0,1])/(b[0,1]-a[0,1])
            return a+(b-a)*t
        for j in range(11,18):
            ids = list(rows[j])
            y = P[ids,1].mean()
            section = ring_at(y)
            centre = section.mean(axis=0)
            def polar(a):
                offset = a-centre
                return np.arctan2(offset[:,0],offset[:,2]), np.hypot(offset[:,0],offset[:,2])
            angle,radius = polar(section)
            theta,_ = polar(P[ids])
            # Grow the cuff radially over the contact patch. The low detail
            # sock has 12-16 points to a ring, allow for chord shortening.
            thickness = [3., 3.3, 3.7, 4.6, 5.6, 5.1, -5.1][j-11]
            width = np.interp(theta, angle, radius, period=2*np.pi)+thickness*.001*k
            aim = np.stack([np.sin(theta)*width, np.zeros_like(width),np.cos(theta)*width],axis=1)
            w = [.06, .22, .52, .90, 1., 1., 1.][j-11]
            P[ids] += w*(aim+centre-P[ids])
            cuff[ids] = w
        # Leave the lowest shin loop under the cloth even at the
        # sparsest detail level. Its next ring is above the whole roll.
        end = shin[-1]
        P[end] -= .0021*k*unit(P[end]-P[end].mean(axis=0))
    return cuff


def rounded_binding(P, kit, N, k):
    """Turn the point at the bottom of the armscye into a U.
    Front, back and folded return share the same displacement. Move
    the grain with the surface so the trim keeps its rolled highlight.
    """
    i = np.flatnonzero((kit[:, 0] == 192) & (abs(P[:, 0]) > .15*k) &
                       (abs(P[:, 2]+.038*k) < .070*k) &
                       (abs(P[:, 1]-1.545*k) < .057*k))
    x, y, z = (P[i]/k).T
    height, width = .0148, .019
    def move(y, z):
        return (height * bell(z,-.038,width) * bell(y,1.545,.035) *
                (1-ramp(.037,.056,abs(y-1.545))) * ramp(.15,.174,abs(x)))
    d = move(y,z)
    keep = d > .000035
    normal = N[i, :3].astype(float)
    # Inverse transpose of the vertical warp. The outer edge and
    # inner return meet at a crease and must not be averaged together.
    eps = 1.e-5
    dy = (move(y+eps,z)-move(y-eps,z))/(2*eps)
    dz = (move(y,z+eps)-move(y,z-eps))/(2*eps)
    normal[:,1] /= 1.+dy
    normal[:,2] -= normal[:,1]*dz
    P[i[keep],1] += k*d[keep]
    N[i[keep],:3] = np.rint(127*unit(normal[keep])).astype('i1')


def fair_short_hems(meta, P, N, triangles):
    """Fair the cloth along each circular border. Keep the folded return
    in phase with the double stripe. Leave the thigh, split and waist
    free to shape each silhouette. Never add a seam or new cloth point.
    """
    height = meta['h']/2.14
    start, count = next(v for k,v in meta['parts'].items() if 'Shorts' in k)
    neighbours, boundary = {}, set()
    for tri in triangles[start:start+count]:
        for a,b in zip(tri,(tri[1],tri[2],tri[0])):
            neighbours.setdefault(a,set()).add(b)
            neighbours.setdefault(b,set()).add(a)
            if (b,a) in boundary:
                boundary.remove((b,a))
            else:
                boundary.add((a,b))
    links = dict(boundary)
    # Follow mesh connectivity rather than relying on vertex order.
    for side in [-1,1]:
        begin = min(i for i in links if P[i,1]<.85*height and side*P[i,0]>0)
        ring = [begin]
        while links[ring[-1]] != begin:
            ring.append(links[ring[-1]])
            assert len(ring)<=40
        assert len(ring)==40
        rings, used = [ring], set(ring)
        for _ in range(10):
            # The source meshes use different diagonals. Trace the next
            # circumference and align the whole row, never independent
            # nearest points which can pinch two columns together.
            layer = set().union(*(neighbours[i] for i in ring)) - used
            assert len(layer)==40, (meta['id'], len(rings), len(layer))
            first = min(layer)
            chain = [first, min(neighbours[first] & layer)]
            while len(chain) < 40:
                step = (neighbours[chain[-1]] & layer) - set(chain)
                assert len(step)==1, (meta['id'],len(rings),len(step))
                chain.append(step.pop())
            assert first in neighbours[chain[-1]]
            # Minimise the sum of squared distances. Per-column
            # connections can alternate between the two triangulations.
            cycles = [row[j:]+row[:j] for row in (chain,chain[::-1]) for j in range(40)]
            loss = np.sum((P[cycles]-P[ring])**2, axis=(1,2))
            ring = cycles[np.argmin(loss)]
            rings.append(ring)
            used.update(ring)
        ix = np.array(rings)
        old = P[ix]
        line = np.mean(old[1:5],axis=0)
        def blur(r):
            return .25*np.roll(r,1,axis=0)+.5*r+.25*np.roll(r,-1,axis=0)
        shift = (.5*blur(blur(line))+.5*blur(line)-line)*0.85
        radial = line-line.mean(axis=0)
        radial[:,1] = 0
        # Give more clearance to the inner fold beside the moving thigh.
        clearance = .0025 + .006*ramp(.073,.105,np.linalg.norm(line-line.mean(axis=0),axis=1)/height)
        radial = unit(radial)
        inward = (shift*radial).sum(axis=1)
        shift -= np.minimum(0.,inward+clearance*height)[:,None]*radial
        shift *= np.minimum(1.,.0095*height/np.maximum(1e-8,np.linalg.norm(shift,axis=1)))[:,None]
        weight = np.array([1,1,1,1,1,.96,.85,.68,.44,.22,.06])
        # Very short, oblique triangles in the return can turn inside
        # out when the hem is eased. Back off locally, across the whole
        # fold, testing the actual 1/14000 m positions the game decodes.
        column = np.full(len(P), -1, dtype=int)
        column[ix] = np.arange(40)
        faces = triangles[start:start+count]
        faces = faces[(column[faces]>=0).any(axis=1)]
        def normals(q):
            a,b,c = q[faces].transpose(1,0,2)
            return np.cross(b-a,c-a)
        before = normals(P)
        areas = np.linalg.norm(before,axis=1)
        factor = np.ones(40)
        test = P.copy()
        for _ in range(18):
            new = old+weight[:,None,None]*(factor[:,None]*shift)[None,:,:]
            test[ix] = np.rint(new*14000)/14000
            after = normals(test)
            size = np.linalg.norm(after,axis=1)
            bad = ((before*after).sum(axis=1)<.69*areas*size) | (size<.65*areas)
            if not bad.any():
                break
            limit = np.ones(40)
            columns = column[faces[bad]]
            limit[columns[columns>=0]] = .74
            for offset in (1,-1):
                limit = np.minimum(limit, .54+.46*np.roll(limit, offset))
            factor *= limit
        else:
            raise ValueError('Review hem winding on '+meta['id'])
        # Rotate the original highlight along the new hem tangent. Retain
        # the crease where the edge folds back against the inside panel.
        def tangent(p):
            return unit((np.roll(p,-1,axis=1)-np.roll(p,1,axis=1)).reshape(-1,3))
        u,v = tangent(old),tangent(new)
        w = np.cross(u,v)
        norm = N[ix,:3].reshape(-1,3).astype(float)
        skew = np.cross(w,norm)
        norm += skew + np.cross(w,skew)/(1.+np.sum(u*v,axis=1,keepdims=True))
        N[ix,:3] = np.rint(127*unit(norm)).astype('i1').reshape(old.shape)
        P[ix] = new


def edit(meta):
    n = meta['n']
    raw = open(folder/(meta['id']+'.dat'), 'rb')
    def take(dtype, width=4):
        return np.fromfile(raw, dtype, n*width).reshape(n,width)
    P = take('<f4',3).astype(float)
    N = take('i1')
    kit = take('u1')
    tri = np.fromfile(raw, '<u4', meta['t']).reshape(-1,3).astype(int)
    raw.close()
    calves(meta, P)
    rounded_binding(P, kit, N, meta["h"]/2.14)
    region = np.zeros(n, dtype=int)
    garment = []
    for label,(start,count) in meta['parts'].items():
        f = tri[start:start+count]
        if 'Upper body' in label:
            region[f] = 1
        elif 'quadriceps' in label:
            region[f] = 2
        elif 'Shorts' in label or 'Jersey' in label:
            garment.extend(f.tolist())
    arm, leg, lift, form = anatomy(meta, P, kit, region)
    k = meta['h']/2.14
    cloth = BVHTree.FromPolygons(P.tolist(),garment,all_triangles=True)
    for i in np.flatnonzero(arm+leg):
        distance = cloth.find_nearest(P[i],.060*k)[3]
        if distance is None:continue
        arm[i] *= ramp(.033, .057, distance/k) if distance < .057*k else 1.
        leg[i] *= ramp(.018, .043, distance/k)
    mask = arm+leg
    ids = np.flatnonzero((mask>0.0001)|(region==2))
    mesh = bpy.data.meshes.new('Athlete '+meta['id'])
    skin = (region>0) & (kit[:,0]==64)
    socks = (kit[:,0]==124) & (P[:,1]<.65*k)
    surface = tri[np.all((skin|socks)[tri],axis=1)]
    mesh.from_pydata((P@basis).tolist(), [], surface.tolist())
    mesh.update()
    normals = lambda a: unit(a.astype(float))
    old = normals(N[:,:3])
    # Tangential relaxation equalises the sampling on the voxel remesh
    # without shrinking the deltoid. Leave the planar calf rings intact.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    active = [bm.verts[i] for i in ids if arm[i]>.01]
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=active, factor=.35, use_axis_x=True,
                              use_axis_y=True, use_axis_z=True)
    bm.to_mesh(mesh)
    bm.free()
    src = np.empty(3*n,dtype='f')
    mesh.vertices.foreach_get('co',src)
    slide = src.reshape(-1,3)@basis.T-P
    slide -= .54*np.sum(slide*old,axis=1)[:,None]*old
    slide *= np.minimum(1,.0023*k/np.maximum(.0001,np.linalg.norm(slide,axis=1)))[:,None]
    delta = slide*arm[:,None]+old*(arm*lift*k/1000)[:,None]
    axis = old.copy()
    axis[:,1]=0
    delta += unit(axis)*(leg*form*k/1000)[:,None]
    sculpt = P+delta
    cuff = cuffs(meta, sculpt, tri)
    ids = np.union1d(ids, np.flatnonzero(cuff))
    sculpt = np.round(sculpt*14000)/14000
    mesh.vertices.foreach_set('co',(sculpt@basis).astype('f').reshape(-1))
    mesh.update()
    # Subdivide only the temporary sculpt. Bake its surface directions,
    # then discard the extra faces. Preserve all seams and LOD indices.
    obj = bpy.data.objects.new(meta['id'],mesh)
    bpy.context.scene.collection.objects.link(obj)
    sub = obj.modifiers.new('Sculpt surface','SUBSURF')
    sub.levels = 1
    deps = bpy.context.evaluated_depsgraph_get()
    deps.update()
    high = obj.evaluated_get(deps).to_mesh()
    high.calc_loop_triangles()
    pts = np.empty(3*len(high.vertices),dtype='f')
    ns = np.empty_like(pts)
    high.vertices.foreach_get('co',pts)
    high.vertices.foreach_get('normal',ns)
    pts = pts.reshape(-1,3)
    ns = ns.reshape(-1,3)
    faces = np.empty(len(high.loop_triangles)*3,dtype=np.int32)
    high.loop_triangles.foreach_get('vertices',faces)
    faces = faces.reshape(-1,3)
    bvh = BVHTree.FromPolygons(pts.tolist(),faces.tolist(),all_triangles=True)
    sampled = np.zeros_like(P)
    hit = [bvh.find_nearest(v) for v in (sculpt[ids]@basis).tolist()]
    abc = faces[[f[2] for f in hit]]
    x = np.asarray([tuple(f[0]) for f in hit])
    a,b,c = pts[abc].transpose(1,0,2)
    area = np.cross(b-a,c-a)
    def weight(q,r):
        return (np.sum(np.cross(q-x,r-x)*area,axis=1)/
                np.maximum(1.e-18, np.sum(area**2,axis=1)))[:,None]
    n1,n2,n3=ns[abc].transpose(1,0,2)
    sampled[ids]=(weight(b,c)*n1+weight(c,a)*n2+weight(a,b)*n3)@basis.T
    obj.evaluated_get(deps).to_mesh_clear()
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.meshes.remove(mesh)
    blend = (.76*arm+.94*(region==2))*ramp(.50,.86,np.sum(old*sampled,axis=1))
    blend += .22*cuff*ramp(.20,.84,np.sum(old*sampled,axis=1))
    normal = unit(old+(unit(sampled)-old)*blend[:,None])
    # At the back of the armpit a very small voxel triangle can
    # carry a sharply different normal from the flank. Smooth just
    # that transition, without blending across to the jersey or neck.
    pit = (region == 1) & (kit[:,0] == 64) & (kit[:,1] == 0)
    w = (.68*pit*ramp(1.395,1.520,P[:,1]/k)*
         (1-ramp(1.641,1.731,P[:,1]/k))*
         ramp(.075,.146,np.abs(P[:,0])/k)*
         (1-ramp(.22,.297,np.abs(P[:,0])/k)))
    ring = np.union1d(ids, np.flatnonzero(w))
    edges = surface[np.any(w[surface]>0,axis=1)]
    for _ in range(2):
        total = np.zeros_like(P)
        for j in range(3):
            np.add.at(total, edges[:,j], normal[edges[:,(j+1)%3]])
        normal = unit(normal+(unit(total)-normal)*w[:,None])
    ids = ring
    N[ids,:3] = np.rint(127*normal[ids]).astype('i1')
    fair_short_hems(meta, sculpt, N, tri)
    out = np.empty((n,9),dtype='u1')
    out[:,:6] = np.rint(sculpt*14000).astype('<i2').view('u1')
    out[:,6:] = N[:,:3].view('u1')
    out.tofile(folder/(meta['id']+'.mesh'))
    print(meta['id'],len(ids),round(1000*np.max(np.linalg.norm(delta,axis=1)),2),'mm',
          'shin vertices',sum(map(np.size,meta['legs'])),flush=True)

for athlete in json.loads((folder/'athletes.json').read_text()):
    edit(athlete)
