'use strict'
const $=id=>document.getElementById(id)
const images={"alpine": "alpine.jpg", "breakers": "breakers.png", "chart": "chart.jpg", "coast": "coast.png", "froth": "froth.jpg", "rock": "rock.jpg", "sky": "sky.jpg", "surf": "surf.png", "swell": "swell.png", "titanium": "titanium.jpg", "trees": "trees.png", "vapor": "vapor.png"},radioClips={"ace": "audio/radio/ace.mp3", "air": "audio/radio/air.mp3", "bandits": "audio/radio/bandits.mp3", "beacon": "audio/radio/beacon.mp3", "bonus": "audio/radio/bonus.mp3", "caught": "audio/radio/caught.mp3", "deck": "audio/radio/deck.mp3", "escort": "audio/radio/escort.mp3", "final": "audio/radio/final.mp3", "fire": "audio/radio/fire.mp3", "fleet": "audio/radio/fleet.mp3", "home": "audio/radio/home.mp3", "loss": "audio/radio/loss.mp3", "medic": "audio/radio/medic.mp3", "raft": "audio/radio/raft.mp3", "returning": "audio/radio/returning.mp3", "saved": "audio/radio/saved.mp3", "sea": "audio/radio/sea.mp3", "storm": "audio/radio/storm.mp3", "strait": "audio/radio/strait.mp3", "trace": "audio/radio/trace.mp3", "volcano": "audio/radio/volcano.mp3", "waveoff": "audio/radio/waveoff.mp3", "wind": "audio/radio/wind.mp3"},soundFiles={"blast": "sfx/blast.mp3", "burn": "sfx/burn.mp3", "cannon": "sfx/cannon.mp3", "flare": "sfx/flare.mp3", "heavy": "sfx/heavy.mp3", "idle": "sfx/idle.mp3", "impact": "sfx/impact.mp3", "latch": "sfx/latch.mp3", "launch": "sfx/launch.mp3", "pass": "sfx/pass.mp3", "rain": "sfx/rain.mp3", "roar": "sfx/roar.mp3", "rocket": "sfx/rocket.mp3", "splash": "sfx/splash.mp3", "thunder": "sfx/thunder.mp3"},arsenalFiles={"bloom": "arsenal/bloom.mp3", "bloomgun": "arsenal/bloomgun.mp3", "bloomopen": "arsenal/bloomopen.mp3", "bolt": "arsenal/bolt.mp3", "boltgun": "arsenal/boltgun.mp3", "lynx": "arsenal/lynx.mp3", "lynxburst": "arsenal/lynxburst.mp3", "lynxgun": "arsenal/lynxgun.mp3", "pulse": "arsenal/pulse.mp3", "pulsegun": "arsenal/pulsegun.mp3", "quake": "arsenal/quake.mp3", "quakegun": "arsenal/quakegun.mp3", "tide": "arsenal/tide.mp3", "tidedive": "arsenal/tidedive.mp3", "tidegun": "arsenal/tidegun.mp3"}
// Coordinates are metres. Local -Z points down the nose.
const T=THREE, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), PI=Math.PI
const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(n,hi))
const smooth=(x,target,rate,dt)=>target+(x-target)*Math.exp(-rate*dt)
const mesh=(parent,g,m,x=0,y=0,z=0)=>{
    const obj=new T.Mesh(g,m)
    obj.position.set(x,y,z)
    parent.add(obj)
    return obj
}
const reflective=new Map()
function steel(color,metalness=.4,roughness=.53,options={}){
    const material=new T.MeshStandardMaterial({color,metalness,roughness,...options})
    reflective.set(material,material.envMapIntensity)
    if(lastExposure>=0)material.envMapIntensity*=lastExposure
    return material
}
function grid(rows,cols,point,flip=false) {
    const pos=[],uv=[],idx=[]
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const [x,y,z,u=0,v=0,opposite=false]=point(i,j)
        pos.push(x,y,z)
        // Two-sided markings share the top two-thirds of the atlas for unlettered surfaces.
        if(opposite&&v>=.5)uv.push(.625*u,(v-.5)/1.5)
        else uv.push(u,(v+(opposite?0:.5))/1.5)
        if(i&&j) {
            const d=i*cols+j,a=d-cols-1,b=d-1,c=d-cols
            if(flip)idx.push(a,c,b,c,d,b)
            else idx.push(a,b,c,c,b,d)
        }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
}
// Batch fixed parts by material. The aircraft stays movable as a single object.
function batch(plane) {
    const bins=new Map()
    for(const m of plane.children) {
        if(!bins.has(m.material))bins.set(m.material,{position:[],uv:[],normal:[],indices:[]})
        const b=bins.get(m.material),offset=b.position.length/3
        m.updateMatrix()
        const g=m.geometry.applyMatrix4(m.matrix)
        for(const key of ['position','uv','normal'])for(const x of g.attributes[key].array)b[key].push(x)
        if(g.index)for(const x of g.index.array)b.indices.push(x+offset)
        else for(let i=0;i<g.attributes.position.count;i++)b.indices.push(offset+i)
        g.dispose()
    }
    plane.clear()
    for(const [mat,data] of bins) {
        const g=new T.BufferGeometry()
        for(const key of ['position','uv','normal'])g.setAttribute(key,new T.Float32BufferAttribute(data[key],key==='uv'?2:3))
        g.setIndex(data.indices)
        const m=mesh(plane,g,mat)
        m.castShadow=!mat.transparent
        m.receiveShadow=true
    }
    return plane
}
function buildJet(atlas,small=false,spec=aircraft[0]) {
    const plane=new T.Group()
    const elevators=[],sections=[]
    plane.name=small?'Specter':spec.code+' '+spec.name
    const wraith=spec.name==='Wraith',talon=spec.name==='Talon',bison=spec.name==='Bison'
    const manta=spec.name==='Manta',shrike=spec.name==='Shrike',comet=spec.name==='Comet'
    const variant=variants[spec.name]
    const hull=steel(0xffffff,.38,.48,{map:atlas,bumpMap:small?null:atlas,bumpScale:.016})
    hull.name='Airframe'
    const rim=steel(0x515b65,.65,.34),edge=steel(0x969a9e,.57,.37),dark=steel(0x212731,.45,.44),black=steel(0x070c11,.05,.96)
    const amber=steel(spec.trim,.19),tint=steel(0x282f36,.73,.132,{transparent:true,opacity:.755,envMapIntensity:2.82})
    let parent=plane
    const part=(g,m,x,y,z)=>mesh(parent,g,m,x,y,z)
    const box=(x,y,z,w,h,l,m)=>part(new T.BoxGeometry(w,h,l),m,x,y,z)
    const orb=(x,y,z,w,h,l,m)=>{
        const o=part(new T.SphereGeometry(1,20,14),m,x,y,z)
        o.scale.set(w,h,l)
        return o
    }
    const tube=(x,y,z,r1,r2,l,m,segments=24,open=false)=>{
        const o=part(new T.CylinderGeometry(r1,r2,l,segments,1,open),m,x,y,z)
        o.rotation.x=-PI/2
        return o
    }
    function pipe(pts,r,m) {
        const path=new T.CatmullRomCurve3(pts.map(p=>V(...p)))
        part(new T.TubeGeometry(path,pts.length*3,r,6,false),m)
    }
    const pow=(n,p)=>Math.sign(n)*Math.pow(Math.abs(n),p)
    // Stations are z, centre offset, centre height, half beam, crown, keel, roundness and intake rake.
    function loft(stations,mat=hull) {
        const count=small?10:28
        for(const side of [-1,1]){
            part(grid(stations.length,count+1,(i,j)=>{
                const [zc,xc,yc,rx,rt,rb,expo=1,rake=0]=stations[i]
                const a=j*PI/count,sy=pow(Math.cos(a),expo),sx=pow(Math.sin(a),expo)
                const x=xc+sx*rx,y=yc+sy*(sy>0?rt:rb)
                const z=zc-rake*sy
                return [x*side,y,z,clamp((z+11)/20),1-j/count*.25,side>0]
            },side<0),mat)
        }
    }
    if(variant)loft(variant.body)
    else if(manta)loft([
        [-8.62,0,-.12,.04,.06,.04],[-7.34,0,-.04,.77,.38,.37],[-6.42,0,0,1.36,.59,.53],
        [-4.3,0,.05,2.19,.713,.786,.83],[-1.83,0,.02,3.65,1.03,.82,.8],[.82,0,0,4.47,.84,.67,.7],
        [2.46,0,.016,3.68,.582,.533],[4.13,0,0,1.64,.292,.318],[6.43,0,0,.017,.02,.02]
    ])
    else if(bison)loft([
        [-8.62,0,-.23,.15,.17,.15],[-8.42,0,-.18,.49,.38,.48],[-7.86,0,-.13,.756,.536,.7,.73],
        [-6.65,0,.018,.883,.562,.93,.7],[-4.65,0,.045,.991,.682,1.061,.74],[-2.1,0,0,1.129,.88,1.102,.69],
        [1.63,0,0,1.145,.88,1.022,.73],[4.74,0,.208,.711,.57,.586],[7.5,0,.33,.381,.371,.348],[8.12,0,.39,.093,.131,.131]
    ])
    else if(comet||talon)loft([
        ...(comet?[[-8.53,0,-.14,.56,.54,.55],[-8.24,0,-.11,.725,.605,.68],[-7.45,0,-.04,.8,.552,.77]]:
            [[-12.48,0,-.05,.02,.02,.02],[-11.7,0,-.1,.162,.149,.137],[-9.51,0,-.1,.48,.38,.33],[-7.8,0,.01,.69,.49,.55]]),
        [-6.55,0,.024,.819,.58,.757],[-4.43,0,.02,.964,.699,.888],[-2.35,0,0,1.064,.945,.982,.91],
        [-.18,0,0,1.21,1.084,1.125],[2.22,0,0,1.156,1.044,1.075],[4.52,0,-.03,1.01,.982,1.018],
        [comet?5.55:6.53,0,0,comet?.769:1,comet?.747:1,comet?.758:1]
    ])
    else loft([
        [-10.65,0,-.15,.012,.018,.017],[-10.39,0,-.133,.122,.105,.097],
        [-9.7,0,-.112,.33,.242,.22],[-8.7,0,-.084,.536,.394,.34],
        [-7.55,0,-.028,.704,.535,.48],[-6.84,0,.02,.764,.567,.592],
        [-5.68,0,.039,.862,.629,.709,.88],[-4.52,0,.068,.928,.74,.798,.84],
        [-3.38,0,.07,1.048,.8,.88,.78],[-2.16,0,.04,1.302,.937,.93,.75],
        [-.6,0,.04,1.56,.954,.9,.85],[1.7,0,.06,1.67,.812,.75,.86],
        [3.76,0,.04,1.535,.663,.657],[5.72,0,.015,1.026,.425,.523],
        [6.28,0,-.02,.617,.35,.412],[7.57,0,-.04,.245,.172,.17],[7.9,0,-.02,.08,.08,.08]
    ])
    const canopy=[
        [-6.64,.57,.012,.013],[-6.32,.601,.25,.181],[-5.86,.634,.424,.418],
        [-5.38,.66,.521,.627],[-4.86,.699,.58,.747],[-4.3,.713,.59,.757],
        [-3.75,.756,.566,.698],[-3.15,.801,.507,.562],[-2.54,.85,.415,.398],
        [-1.87,.904,.301,.213],[-1.36,.944,.081,.044]]
    loft(canopy.map(([z,y,w,h])=>[z,0,y,w,h,.11]),small?dark:tint)
    if(!small) {
        orb(0,.81,-4.26,.4,.43,.34,black)
        box(0,1.021,-3.92,.46,.61,.19,dark).rotation.x=.24
        box(0,1.223,-3.92,.423,.28,.237,black)
        orb(0,1.173,-4.418,.203,.231,.231,edge)
        orb(0,1.183,-4.505,.209,.134,.19,black)
        orb(0,1.083,-4.637,.119,.099,.08,rim)
        orb(0,.74,-5.39,.454,.261,.412,dark)
        box(0,1.034,-5.33,.269,.218,.022,tint).rotation.x=-.31
        for(const s of [-1,1]) {
            pipe(canopy.map(([z,y,w])=>[s*w,y+.01,z]),.047,dark)
            pipe(canopy.map(([z,y,w])=>[s*w,y+.043,z]),.014,edge)
            pipe([[s*.017,1.07,-4.67],[s*.172,.99,-4.659],[s*.235,.794,-4.47]],.034,dark)
            box(.302*s,1.059,-3.736,.05,.155,.137,rim)
        }
        for(const i of [3,8]) {
            const [z,y,w,h]=canopy[i]
            pipe(Array.from({length:19},(_,k)=>{
                const a=k*PI/18
                return [Math.cos(a)*w,y+h*Math.sin(a),z+.141*Math.sin(a)]
            }),.035,dark)
        }
        if(variant){
            const nose=variant.body[0]
            tube(0,nose[2],nose[0]-.13,.008,.037,.38,edge)
            if(spec.weapon==='Bolt'){
                for(const sign of [-1,1]){
                    box(sign*.17,-.73,-7.62,.184,.24,5.42,dark)
                    box(sign*.17,-.821,-7.95,.086,.085,4.87,amber)
                }
                box(0,-.56,-8.34,.52,.32,2.83,rim)
            }
            if(spec.weapon==='Tide'){
                orb(0,-.91,-7.08,.82,.61,1.54,dark)
                orb(0,-1.12,-7.68,.48,.358,.53,tint)
                box(0,1.39,.41,.36,1.58,1.28,rim).rotation.x=.24
                orb(0,2.21,.53,2.48,.32,2.22,edge)
                orb(0,2.25,.53,2.53,.234,2.28,dark)
                orb(0,2.32,.53,2.22,.213,2.02,hull)
            }
            if(spec.weapon==='Pulse'){
                orb(0,1.014,.34,.736,.324,2.47,rim)
                for(let k=0;k<5;k++)box(0,1.31,k*.25-.29,.51,.045,.095,amber)
            }
            if(spec.weapon==='Lynx'){
                for(const sign of [-1,1]){
                    box(sign*.62,-1.08,-.99,.96,.128,3.93,dark)
                    for(let j=0;j<4;j++)box(sign*.62,-1.14,-2.74+j*.9,.88,.035,.81,rim)
                }
            }
        }
        if(wraith||shrike||talon)tube(0,-.1,talon?-12.61:-10.78,.009,.034,.392,rim)
        box(0,1.076,-.245,.037,.36,.22,rim).rotation.x=.43
        if(!manta)box(0,.795,2.788,.054,.42,.32,edge).rotation.x=.52
        if(wraith||shrike)tube(0,-.02,7.917,.09,.047,.22,dark)
        if(spec.weapon==='Quake'||spec.weapon==='Lynx'){
            const [x,y,z]=spec.muzzles[0]
            orb(x,y+.18,z+1.53,.428,.389,1.35,rim)
            tube(x,y,z+.73,.149,.21,1.44,dark)
            for(let i=0;i<4;i++)tube(x,y,z+i*.137,.188,.19,.064,edge)
            tube(x,y,z-.045,.132,.132,.038,black)
        }else if(bison){
            tube(.19,-.49,-8.44,.223,.32,1.16,dark)
            for(let i=0;i<7;i++)tube(.19+.139*Math.sin(i*.898),-.49+.139*Math.cos(i*.898),-9.14,.052,.052,.44,rim,10)
            tube(.19,-.49,-9.31,.211,.211,.063,black)
        }else for(const [x,y,z] of spec.muzzles){
            tube(x,y,z+.79,.085,.155,.86,rim)
            tube(x,y,z+.225,.055,.075,.45,dark)
            tube(x,y,z,.04,.04,.01,black,12)
        }
        if(comet){
            tube(0,-.14,-8.535,.56,.59,.16,edge)
            tube(0,-.14,-8.637,.484,.499,.048,black)
            box(0,-.14,-8.68,.068,.941,.068,rim)
        }
        // Dorsal radio aerials, infrared sensor and the pressure probes under the nose.
        orb(.383,.516,-6.422,.121,.115,.19,dark)
        orb(.383,.543,-6.475,.085,.093,.144,tint)
        for(const s of [-1,1]){
            box(s*.347,.933,.232,.169,.044,.745,rim).rotation.z=-s*.124
            if(!bison&&!manta&&!talon&&!variant){
                tube(s*.72,-.114,-7.512,.008,.028,.593,edge,12).rotation.y=-s*.16
                tube(s*.68,-.112,-7.168,.033,.052,.208,dark,12)
            }
            pipe([[s*.595,-.452,-5.2],[s*.649,-.533,-5.043],[s*.626,-.632,-4.762]],.023,rim)
        }
    }
    // Each foil has a rounded leading edge and a thin, straight trailing edge.
    const section=[[0,0],[.013,.46],[.058,.78],[.19,1],[.55,.87],[.83,.51],[1,.065],[1,-.065],[.83,-.42],[.48,-.72],[.16,-.8],[.047,-.64],[.01,-.35],[0,0]]
    const stores=new T.Group()
    stores.name='Ordnance'
    const casing=steel(manta?0x394959:0xd5d4c7,.25)
    for(const s of [-1,1]){
        const tipGroup=new T.Group(),seam=spec.span*.32
        function foil(rows,vertical=false,material=hull,split=true) {
            if(vertical&&(comet||talon||variant?.single)&&s<0)return
            // Divide the actual foil at a shared rib so the outer panel can tear off.
            if(split&&!vertical&&rows[0][0]<seam&&rows.at(-1)[0]>seam){
                const i=rows.findIndex(row=>row[0]>=seam),a=rows[i-1],b=rows[i]
                const rib=a.map((n,k)=>n+(b[k]-n)*(seam-a[0])/(b[0]-a[0]))
                parent=tipGroup
                foil([rib,...rows.slice(i)],false,material,false)
                parent=plane
                foil([...rows.slice(0,i),rib],false,material,false)
                return
            }
            const points=rows.concat([rows.at(-1).map((x,i)=>i===4?.001:x)])
            for(const [offset,length] of vertical?[[0,7],[6,2],[7,7]]:[[0,section.length]])part(grid(points.length,length,(i,j)=>{
                const [cx,cy,start,stop,w]=points[i],[q,t]=section[j+offset]
                const z=start+q*(stop-start)
                if(vertical)return [(cx+t*w)*s,cy,z,.625+clamp((z-rows[0][2])/(rows[0][3]-rows[0][2]))*.367,.235+.246*cy/rows.at(-1)[1],offset===7?s<0:s>0]
                return [cx*s,cy+t*w,z,clamp((z+4)/12)*.625,.5-cx/(spec.span*1.055)]
            },vertical?s<0:s>0),material)
        }
        // Each airframe has its own wing sections and pivoting control surfaces.
        if(variant){
            variant.surfaces.forEach((rows,index)=>foil(rows,index===1))
        }else if(talon){
            foil([[.63,0,-4.7,6.24,.27],[1.7,-.05,-3.4,6.21,.32],[3.22,0,-.61,6.08,.19],[6.55,.1,4.48,5.99,.059]])
            foil([[0,.65,.23,6.55,.17],[0,1.18,1.4,6.83,.136],[0,4.52,4.52,6.48,.046]],true)
            foil([[.81,.33,-5.28,-2.62,.092],[3.03,.49,-3.78,-2.96,.044]])
        }else if(bison){
            foil([[.62,-.27,-1.68,2.74,.304],[3.41,-.267,-1.42,2.44,.236],[8.79,.282,.24,2.34,.149],[9.64,.39,.65,2.08,.069]])
            foil([[3.76,.012,5.12,8.17,.154],[3.76,.691,5.08,8.2,.132],[3.84,3.02,5.93,8.03,.066]],true)
            foil([[.23,.37,5.59,8.05,.166],[3.89,.382,5.94,7.83,.084]])
        }else if(shrike){
            foil([[1.11,0,.18,5.75,.245],[2.44,.12,.87,5.53,.29],[7.62,.32,-2.58,-.73,.071]])
            foil([[1.4,.34,2.99,7.28,.176],[2.11,1.5,3.49,7.15,.118],[3.36,3.36,5.51,6.62,.056]],true)
            foil([[1.61,.06,4.6,5.94,.127],[1.88,-.04,4.9,7.8,.121],[3.92,-.31,6.29,7.73,.061]])
            foil([[.8,.36,-4.78,-2.13,.14],[3.75,.42,-3.23,-1.89,.064]])
        }else if(manta){
            foil([[.51,.11,-7.74,5.81,.28],[2.52,.14,-5.06,3.65,.56],[4.71,.09,-2.92,5.88,.38],[7.58,.01,-.12,3.74,.262],[12.23,.06,4.29,5.17,.053]])
            foil([[4.71,.09,5.77,5.97,.042],[7.58,.01,3.53,4.56,.113],[10.62,.034,4.02,4.79,.071],[12.21,.06,5.06,5.27,.032]])
        }else if(comet){
            foil([[.53,-.017,-3.13,1.79,.267],[1.69,-.081,-2.2,1.86,.179],[6.23,.174,1.42,3.37,.062]])
            foil([[0,.62,1.54,6.09,.187],[0,1.26,2.56,6.04,.15],[0,3.67,4.74,6.26,.083]],true)
            parent=tipGroup
            orb(s*6.23,.166,2.12,.229,.226,2.39,edge)
            tube(s*6.23,.166,1.21,.218,.223,.18,amber)
            parent=plane
            foil([[0,2.46,3.36,5.62,.111],[3.044,2.513,5.26,6.39,.052]])
        }else{
            foil([[.54,.036,-7.61,-.4,.05],[.837,.073,-6.28,2.85,.141],[1.463,.107,-4.547,4.99,.259],[2.088,.09,-3.847,5.276,.293],[2.47,.074,-2.64,5.107,.222],[6.917,-.067,1.991,3.729,.081]])
            foil([[1.346,.361,1.852,6.948,.161],[1.593,.936,2.26,6.861,.123],[2.728,3.688,4.422,6.142,.048]],true)
            foil([[1.536,.005,3.512,5.67,.148],[1.871,-.057,4.124,7.948,.118],[2.06,-.123,4.373,8.031,.134],[4.207,-.375,6.523,7.459,.065]])
        }
        if(!small){
            const tail=plane.children.at(-1)
            tail.removeFromParent()
            tail.name=s<0?'Port stabilator':'Starboard stabilator'
            tail.geometry.computeBoundingBox()
            tail.geometry.boundingBox.getCenter(tail.position)
            tail.geometry.translate(-tail.position.x,-tail.position.y,-tail.position.z)
            tail.castShadow=tail.receiveShadow=true
            elevators.push(tail)
        }
        // Swept intake lips and the blend from a trapezoid to a round jet pipe.
        const nacelle=[
            [-3.55,1.346,-.271,.776,.472,.747,.38,.557],[-3.42,1.346,-.27,.784,.492,.762,.38,.555],
            [-2.32,1.321,-.209,.824,.651,.841,.48,.258],[-.87,1.26,-.176,.902,.864,.885,.65],
            [.53,1.202,-.149,.966,.929,.929,.737],[2.017,1.149,-.118,.978,.958,.932,.891],
            [3.627,1.11,-.113,.931,.912,.905],[5.31,1.072,-.1,.857,.857,.857],[6.137,1.072,-.1,.816,.816,.816]]
        function duct(stations,mat,inside=false){
            const n=small?18:44
            part(grid(stations.length,n+1,(i,j)=>{
                const [z,x,y,w,rt,rb,e=1,rake=0]=stations[i]
                const a=j*2*PI/n,sy=pow(Math.cos(a),e),sx=pow(Math.sin(a),e)
                const Z=z-sy*rake
                return [s*(x+w*sx+sy*rake*.41),y+sy*(sy>0?rt:rb),Z,(Z+5)/12,.75-Math.min(j/n,1-j/n)*.5,s>0]
            },(s<0)!==inside),mat)
        }
        if(variant){
            const shell=variant.duct,lip=shell[0].slice(),interior=shell[1].slice()
            for(const i of [3,4,5]){lip[i]*=.887;interior[i]*=.04}
            lip[0]+=.069
            duct(shell,hull)
            duct([shell[0],lip],edge,true)
            duct([lip,interior],black,true)
            if(spec.weapon==='Quake'){
                duct([[-2.21,3.7,-.068,.05,.06,.04],[-1.39,3.7,0,.52,.49,.46],
                    [1.71,3.7,.08,.538,.56,.53],[5.86,3.7,.42,.341,.49,.33],[8.23,3.7,.63,.119,.27,.166]],hull)
                tube(3.7*s,0,-2.22,.075,.129,.41,amber)
            }
            if(!small){
                const [cx,cy,start,stop]=variant.crown
                foil([[cx-.028,cy-.159,start-.087,stop,.078],[cx,cy,start,stop,.067]],true,amber)
                const [w,h,l]=spec.tip
                const rows=variant.surfaces[0]
                const station=ratio=>{
                    const i=rows.findIndex(v=>v[0]>=w*ratio),a=rows[i-1],b=rows[i]
                    const row=a.map((v,k)=>v+(b[k]-v)*(w*ratio-a[0])/(b[0]-a[0]))
                    row[4]+=.018
                    return row
                }
                parent=tipGroup
                foil([station(.868),station(.912)],false,amber,false)
                foil([station(.935),station(.949)],false,dark,false)
                if(spec.weapon==='Pulse'||spec.weapon==='Bloom'){
                    const long=spec.weapon==='Pulse',len=long?3.54:2.71,r=long?.24:.158
                    tube(s*w,h,l,r,r,len,rim)
                    tube(s*w,h,l-len*.57,.034,r,len*.14,dark)
                    tube(s*w,h,l+len*.55,r,.034,len*.1,black)
                    for(const j of [-1,1])tube(s*w,h,l+j*len*.39,r+.01,r+.01,.11,amber)
                }
                parent=plane
                if(['Quake','Tide'].includes(spec.weapon)){
                    const [z,x,y,r]=shell[0]
                    tube(s*x,y,z-.032,.56*r,.61*r,.08,black)
                    for(let k=0;k<20;k++){
                        const a=k*PI/10
                        box(s*x+.45*r*Math.sin(a),y+.45*r*Math.cos(a),z-.091,.04,.66*r,.05,rim).rotation.z=-a
                    }
                    tube(s*x,y,z-.153,.06,.16,.33,edge)
                }
            }
        }else if(wraith||shrike){
            duct(nacelle,hull)
            const lip=[-3.52,1.346,-.271,.696,.41,.67,.38,.557]
            duct([nacelle[0],lip],edge,true)
            duct([lip,[-2.32,1.311,-.264,.523,.394,.57,.42,.18],[-2.19,1.306,-.262,.001,.001,.001]],black,true)
        }else if(talon||manta){
            const shell=manta?[
                [-2.27,1.96,.73,.79,.34,.43,.41,.27],[-1.8,2,.77,.86,.384,.491,.5,.18],
                [.7,2,.632,.831,.518,.61,.7],[2.39,1.98,.42,.673,.66,.66]]:
                [[-3.81,1.018,-.31,.579,.53,.642,.48,.351],[-3.18,1.013,-.28,.601,.581,.703,.57,.141],
                [-1.37,.923,-.12,.716,.702,.783,.68],[2.81,.413,0,.811,.869,.88],[5.7,.14,0,.878,.936,.914]]
            const lip=shell[0].slice(),end=shell[1].slice()
            for(const i of [3,4,5]){lip[i]*=.88;end[i]=.01}
            lip[0]+=.049
            duct(shell,hull)
            duct([shell[0],lip],edge,true)
            duct([lip,end],black,true)
        }else if(bison){
            duct([[1.43,2.08,1.05,.817,.822,.822],[1.77,2.08,1.05,.921,.936,.936],
                [3.35,2.08,1.05,.939,.964,.964],[4.25,2.08,1.05,.876,.876,.876]],hull)
            tube(s*2.08,1.05,1.43,.826,.868,.16,edge)
            tube(s*2.08,1.05,1.332,.741,.74,.074,black)
            tube(s*2.08,1.05,1.232,.12,.21,.215,rim)
            for(let i=0;i<18;i++){
                const a=i*PI/9
                box(s*2.08+Math.sin(a)*.427,1.05+Math.cos(a)*.427,1.274,.064,.56,.052,rim).rotation.z=-a
            }
            box(s*1.22,.62,3,1.07,.184,1.82,rim).rotation.z=s*.23
            for(const u of [7.04,8.13]){
                const y=u===7.04?-.183:-.041
                box(s*u,y+.18,.84,.159,.43,1.14,rim)
                tube(s*u,y,.84,.179,.177,2.04,dark)
                tube(s*u,y,-.32,.06,.181,.28,edge)
            }
        }
        const [dx,y,z,r]=spec.jet,x=s*dx
        if(dx||s>0){
            tube(x,y,z-1.269*r,.819*r,.824*r,.22*r,dark)
            tube(x,y,z-.969*r,.797*r,.832*r,.555*r,rim)
            tube(x,y,z-.722*r,.844*r,.842*r,.07*r,edge)
            tube(x,y,z-.349*r,.84*r,.704*r,.698*r,dark,24,true)
            tube(x,y,z-.116*r,.698*r,.645*r,.206*r,black)
            if(!small)for(let j=0;j<24;j++){
                const a=j*PI/12
                const petal=box(x+Math.sin(a)*.786*r,y+Math.cos(a)*.786*r,z-.333*r,.185*r,.033*r,.705*r,j%2?rim:edge)
                petal.rotation.set(.207,0,-a,'ZXY')
                const plate=box(x+Math.sin(a)*.82*r,y+Math.cos(a)*.82*r,z-1.01*r,.161*r,.023*r,.436*r,j%3?rim:dark)
                plate.rotation.z=-a
            }
        }
        sections.push({tipGroup,s})
        if(small)continue
        const [w,h,l]=spec.tip
        const light=new T.MeshBasicMaterial({color:s===1?0x4dffd2:0xff3519})
        parent=tipGroup
        box(s*w,h,l,.094,.085,.37,light)
        parent=plane
        if(wraith)box(s*2.702,3.636,5.617,.096,.072,.298,light)
        if(!bison)for(let i=0;i<5;i++)box(s*.96,.653,1.426+i*.114,.355,.056,.063,dark).rotation.z=s*.058
        for(const [i,[span,dy,dz,length]] of spec.mounts.entries()){
            const mount=s*span
            const top=variant?dy+.57:bison?-.17:shrike?.21:comet?.04:0
            if(span>=seam)parent=tipGroup
            box(mount,(dy+top)*.5,dz+length*.102,.147,top-dy,length*.44,rim)
            const store=new T.Group()
            store.position.set(mount,dy,dz)
            parent=store
            if(variant){
                const weapon=spec.weapon
                const r=({Bolt:.178,Quake:.312,Bloom:.24,Tide:.258,Pulse:.213,Lynx:.319})[weapon]
                const skin=weapon==='Lynx'||weapon==='Bolt'?rim:casing
                tube(0,0,0,r*.98,r,length*.76,skin,18)
                tube(0,0,-length*.454,weapon==='Quake'?.16:.024,r*.98,length*.15,dark,18)
                tube(0,0,length*.447,r,r*.63,length*.135,rim)
                for(const j of [-.33,.26])tube(0,0,j*length,r*1.035,r*1.035,.089,amber)
                if(weapon==='Lynx'){
                    for(const sign of [-1,1]){
                        box(sign*.83,0,.46,1.91,.095,.93,rim).rotation.y=-sign*.52
                        box(sign*1.42,0,.81,.17,.117,1.01,amber).rotation.y=-sign*.52
                        box(sign*.36,.216,1.55,.081,.62,.71,dark).rotation.z=-sign*.83
                    }
                    orb(0,.173,-.84,.197,.21,.47,tint)
                }else if(weapon==='Bloom'){
                    for(let k=0;k<3;k++){
                        const x=.223*Math.sin(k*2*PI/3),y=.223*Math.cos(k*2*PI/3)
                        tube(x,y,.18,.116,.116,length*.47,rim,12)
                        tube(x,y,length*.3,.12,.12,.149,amber,12)
                    }
                }else if(weapon==='Bolt'||weapon==='Pulse'){
                    for(let i=0;i<6;i++)tube(0,0,(i-2.5)*.23,r*1.2,r*1.2,.116,weapon==='Bolt'?edge:amber)
                }else{
                    for(const a of [0,PI/2])box(0,0,length*.31,.058,4.3*r,.41,edge).rotation.z=a+PI*.25
                    if(weapon==='Tide')box(0,0,.12,1.38,.055,.5,rim)
                }
            }else if(bison){
                tube(0,0,0,.42,.42,length,rim)
                tube(0,0,-length*.5,.414,.417,.071,dark)
                for(let j=0;j<7;j++){
                    const a=j*PI/3,u=j===6?0:.25
                    tube(u*Math.cos(a),u*Math.sin(a),-length*.515,.08,.11,.07,black,12)
                }
                for(const j of [-1,1])tube(0,0,j*length*.38,.425,.425,.105,amber)
            }else{
                const radius=manta?.217:talon?.152:comet?.093:.115
                tube(0,0,0,radius*.96,radius,length*.81,casing,14)
                tube(0,0,-length*.481,.014,.97*radius,length*.162,dark,14)
                tube(0,0,length*.404,radius,.74*radius,.179,rim,14)
                for(const k of [-.261,-.183,.204])tube(0,0,length*k,1.04*radius,1.04*radius,.06,k===-.183?amber:dark,14)
                for(const k of [0,PI/2]){
                    box(0,0,.319*length,.028,5.1*radius,.12*length,edge).rotation.z=k+.785
                    box(0,0,-.244*length,.025,3.14*radius,.207,rim).rotation.z=k+.785
                }
                if(manta)box(0,0,.16,1.09,.055,.46,rim)
            }
            parent=plane
            store.name=spec.weapon
            store.userData.order=2*i+(s===1?1:0)
            stores.add(batch(store))
        }
    }
    batch(plane)
    for(const {tipGroup,s} of sections){
        const panels=[...batch(tipGroup).children]
        for(const m of panels)m.userData.wing=s
        plane.add(...panels)
    }
    if(!small){
        stores.children.sort((a,b)=>a.userData.order-b.userData.order)
        plane.add(...elevators,stores)
        fitUndercarriage(plane,edge,rim,dark,black,manta)
    }
    return plane
}

function fitUndercarriage(plane,alloy,steelwork,graphite,rubber,manta){
    const ceramic=steel(0xc7cbc6,.36,.42)
    const groups=new T.Group()
    groups.name='Landing gear'
    groups.visible=false
    plane.add(groups)
    function link(parent,a,b,r,material,n=12){
        const delta=b.clone().sub(a)
        const m=mesh(parent,new T.CylinderGeometry(r,r,delta.length(),n),material)
        m.position.copy(a).lerp(b,.5)
        m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize())
        return m
    }
    // Wheel centres are one tyre radius above the deck at a 2.4 m datum.
    for(const s of [0,-1,1]){
        const leg=new T.Group(),radius=s?.355:.262
        leg.name=s?'Main bogie':'Nose bogie'
        leg.position.set(s*1.366,s?-.716:-.473,s?1.664:-5.152)
        const axle=V(.327*s,-2.4+radius-leg.position.y,s?.229:.12)
        const bearing=axle.clone().multiplyScalar(.6)
        link(leg,V(),bearing,.103,ceramic)
        link(leg,bearing,axle,.059,alloy)
        link(leg,bearing,axle.clone().multiplyScalar(.685),.128,graphite)
        link(leg,V(s*-.354,.05,-.76),bearing,.057,steelwork)
        link(leg,V(s*-.28,.031,.78),bearing,.054,ceramic)
        const knee=bearing.clone().add(V(0,-.16,.19))
        link(leg,bearing,knee,.045,steelwork)
        link(leg,knee,axle,.042,ceramic)
        const wheel=(ax,dx,r,thickness,material)=>link(leg,
            V(ax+dx-thickness*.5,axle.y,axle.z),V(ax+dx+thickness*.5,axle.y,axle.z),r,material,24)
        for(const side of s?[s]:[-1,1]){
            const x=axle.x+side*(s?.17:.133)
            const tire=mesh(leg,new T.TorusGeometry(radius*.753,radius*.247,10,28),rubber,x,axle.y,axle.z)
            tire.rotation.y=PI/2
            wheel(x,0,radius*.591,radius*.42,steelwork)
            wheel(x,0,radius*.48,radius*.514,ceramic)
            wheel(x,0,radius*.285,radius*.538,graphite)
            wheel(x,0,radius*.155,radius*.6,alloy)
            for(let i=0;i<8;i++){
                const angle=i*PI/4
                const lug=wheel(x,radius*.264*side,radius*.067,.014,steelwork)
                lug.position.y+=Math.sin(angle)*radius*.384
                lug.position.z+=Math.cos(angle)*radius*.384
            }
        }
        wheel(axle.x,0,.072,s?.322:.245,alloy)
        if(s){
            mesh(leg,new T.BoxGeometry(.047,.724,.76),steelwork,s*.412,-.419,.151).rotation.z=s*.23
            mesh(leg,new T.BoxGeometry(.035,.608,.64),alloy,s*.43,-.419,.151).rotation.z=s*.23
        }else{
            link(leg,V(0,-.66,-.031),V(0,-.66,-.222),.118,graphite)
            link(leg,V(0,-.66,-.221),V(0,-.66,-.243),.103,new T.MeshBasicMaterial({color:0xfff3cf}))
            for(const sign of [-1,1])mesh(leg,new T.BoxGeometry(.038,.53,1.114),alloy,sign*.383,-.33,.26).rotation.z=sign*.32
        }
        groups.add(batch(leg))
    }
    const hook=new T.Group()
    hook.name='Arresting hook'
    hook.position.set(0,-.38,manta?3.06:4.42)
    link(hook,V(),V(0,0,3.19),.048,steelwork)
    for(let i=0;i<6;i++)link(hook,V(0,0,1.61+i*.24),V(0,0,1.72+i*.24),.052,ceramic)
    link(hook,V(0,0,3.19),V(0,.024,3.354),.071,graphite)
    link(hook,V(0,.024,3.354),V(0,.148,3.281),.071,graphite)
    plane.add(batch(hook))
}

// Longitudinal fuselage sections use the same atlas and flight coordinates as the original six.
// Wing stations are span, height, leading and trailing edges, then half thickness.
const variants={
    Razor:{
        body:[[-14.48,0,-.12,.012,.01,.01],[-12.15,0,-.12,.30,.22,.24],[-9.8,0,-.07,.61,.41,.39],[-7,0,0,.81,.61,.66],
            [-5.2,0,0,.94,.72,.79],[-3.26,0,0,1.21,.81,.91,.71],[-.8,0,0,1.82,1.05,.89,.72],[1.85,0,0,1.94,.87,.69,.72],
            [4.4,0,0,1.41,.57,.63],[6.85,0,0,.59,.31,.36],[8.21,0,0,.028,.04,.04]],
        surfaces:[
            [[.61,0,-8.42,6.36,.059],[1.63,.03,-4.72,6.52,.33],[3.95,.052,.33,6.62,.205],[5.31,.12,2.38,6.84,.13],[7.74,.48,5.06,6.91,.046]],
            [[1.68,.15,2.7,7.31,.18],[1.88,1.13,3.48,7.53,.129],[2.73,3.84,6.45,7.49,.04]],
            [[1.92,.14,5.2,7.16,.142],[4.87,.19,6.13,7.46,.043]]],
        duct:[[-4.96,1.35,-.26,.56,.46,.65,.46,.42],[-3.86,1.54,-.18,.73,.747,.812,.48,.24],
            [-1.52,1.56,-.13,.89,.99,.93,.55],[2.53,1.44,-.12,1.01,1.13,1.04,.68],[6.19,1.28,-.12,1.01,1.02,1.02],[7.22,1.28,-.12,.968,.98,.98]],
        crown:[2.69,3.69,6.35,7.47]},
    Kodiak:{
        body:[[-9.18,0,-.21,.08,.082,.11],[-8.83,0,-.19,.54,.47,.53],[-7.53,0,-.17,.87,.65,.77,.71],[-6.28,0,-.06,.98,.68,.85,.75],
            [-4.5,0,-.05,1.16,.78,1,.72],[-3.1,0,-.05,1.25,.9,1.09,.7],[.94,0,0,1.31,.99,1.03,.68],[3.3,0,0,1,.71,.74],[4.7,0,.13,.58,.47,.46],[6.32,0,.13,.04,.04,.04]],
        surfaces:[
            [[.69,-.13,-2.69,3.41,.32],[2.24,-.13,-2.42,3.21,.38],[3.72,-.13,-1.85,2.82,.292],[7.96,.172,-.38,2.65,.179],[10.64,.71,.82,2.34,.068]],
            [[3.68,-.38,4.9,8.41,.21],[3.74,1.43,5.41,8.38,.154],[3.78,3.06,6.37,8.21,.061]],
            [[0,1.49,6.17,8.29,.116],[3.7,1.49,5.95,8.36,.19],[4.93,1.5,6.82,8.53,.047]]],
        duct:[[-2.09,2.23,.64,.72,.72,.72],[-1.72,2.23,.64,.87,.87,.87],[-.65,2.23,.64,.94,.95,.94],[2.56,2.23,.63,.92,.94,.94],[3.47,2.23,.63,.88,.88,.88]],
        crown:[3.78,2.91,6.35,8.2]},
    Swift:{
        single:true,
        body:[[-9.85,0,-.19,.016,.019,.014],[-8.82,0,-.13,.36,.28,.33],[-7.43,0,-.1,.625,.49,.56],
            [-6.42,0,0,.72,.641,.74],[-4.5,0,0,.93,.74,.79],[-2.51,0,.03,1.02,.85,.89],[-.33,0,0,1.22,.972,1.092],
            [2.09,0,0,1.17,1.041,1.045],[4.46,0,.02,.91,.927,.92],[5.61,0,.02,.84,.846,.84]],
        surfaces:[
            [[.71,0,-3.66,4.21,.37],[1.79,-.04,-2.41,4.53,.28],[4.07,.085,1.06,4.48,.13],[5.85,.19,2.86,4.44,.044]],
            [[0,.6,.39,5.14,.191],[0,1.12,1.31,5.25,.11],[0,4.13,4.16,5.14,.04]],
            [[.83,.37,-5.67,-3.83,.101],[1.61,.411,-5.32,-3.76,.119],[3.74,.57,-4.06,-3.44,.045]]],
        duct:[[-4.15,1.01,-.28,.61,.49,.54,.45,.24],[-3.38,1,-.25,.72,.615,.67,.57],[-1.01,.89,-.13,.74,.78,.77,.65],
            [2.31,.51,0,.757,.85,.84],[4.82,.09,0,.84,.9,.87]],
        crown:[0,3.99,4.08,5.13]},
    Marlin:{
        single:true,
        body:[[-10.54,0,-.19,.084,.09,.08],[-9.84,0,-.16,.536,.416,.504],[-8.34,0,-.04,.81,.53,.672],[-6.51,0,.02,.93,.623,.814],
            [-4.67,0,.04,1.32,.73,1.12],[-2.13,0,.045,1.47,.884,1.19],[1.51,0,.13,1.34,1,1.12],[3.85,0,.25,1.09,.91,.86],[6.62,0,.47,.614,.62,.51],[8.24,0,.66,.28,.34,.29],[9.57,0,.7,.061,.07,.07]],
        surfaces:[
            [[.72,.16,-2.74,3.74,.403],[3.6,-.067,-1.86,2.93,.29],[5.25,-.096,-1.16,2.6,.25],[8.33,.65,.73,3.41,.182],[11.04,.93,2.12,3.6,.073]],
            [[0,.62,3.19,8.62,.23],[0,1.57,4.81,8.53,.182],[0,4.18,6.93,8.21,.074]],
            [[0,3.66,5.94,8.59,.173],[2.17,3.73,6.83,8.7,.14],[4.69,3.92,7.61,8.83,.045]]],
        duct:[[-2.95,3.6,.36,.688,.69,.69],[-2.56,3.6,.36,.86,.861,.861],[-1.04,3.6,.36,.894,.91,.908],
            [1.27,3.6,.36,.86,.896,.889],[3.16,3.6,.36,.754,.756,.756]],
        crown:[0,4.06,6.9,8.17]},
    Cipher:{
        body:[[-10.1,0,-.14,.01,.02,.02],[-8.46,0,-.08,.49,.33,.42,.75],[-6.4,0,0,.98,.635,.628,.62],[-4.11,0,.04,1.63,.709,.755,.66],
            [-2.61,0,.032,2.11,.824,.905,.58],[.35,0,0,2.7,1.095,.845,.67],[3.44,0,0,2.02,.497,.489,.54],
            [5.26,0,0,.73,.296,.29,.59],[7.5,0,-.01,.019,.02,.02]],
        surfaces:[
            [[.85,0,-6.81,6.71,.23],[2.54,.11,-4.57,4.33,.308],[4.78,.16,-2.68,4.86,.19],[8.83,.24,.81,2.12,.05]],
            [[1.96,.18,.92,4.81,.134],[3.45,1.51,2.39,5.43,.109],[4.99,2.97,4.33,6.22,.045]],
            [[2.08,.052,3.65,4.64,.145],[4.81,.029,4.16,5.73,.114],[5.84,.033,4.81,5.32,.04]]],
        duct:[[-2.71,1.5,.713,.72,.327,.503,.49,.43],[-2.03,1.47,.76,.873,.42,.51,.5,.179],
            [.43,1.47,.614,.886,.639,.7,.65],[3.15,1.46,.24,.832,.79,.791],[4.64,1.46,.23,.74,.74,.74]],
        crown:[4.86,2.83,4.31,6.13]},
    Atlas:{
        body:[[-12.52,0,-.115,.016,.022,.028],[-11.3,0,-.052,.48,.371,.435],[-9.46,0,-.06,.741,.509,.622],[-6.7,0,-.044,1.13,.652,.84],
            [-4.27,0,-.04,1.36,.79,1.11,.64],[-2.84,0,0,1.68,.87,1.19,.64],[.46,0,0,2.45,1.133,1.078,.724],
            [3.41,0,.02,1.76,1.014,.987],[6.27,0,.12,1.04,.611,.654],[8.9,0,.08,.433,.413,.412],[10.11,0,.04,.038,.028,.021]],
        surfaces:[
            [[.85,.02,-4.92,6.38,.27],[2.58,.1,-3.71,4.41,.44],[4.21,.12,-2.69,4.07,.31],[9.26,.223,2.94,5.47,.21],[12.42,.26,4.96,6.55,.068]],
            [[1.12,.35,4.27,8.31,.21],[1.76,1.61,5.38,8.49,.18],[2.77,3.95,7.64,9.16,.071]],
            [[1.22,.29,-5.5,-3.53,.1],[4.02,.58,-4.11,-3.12,.054]],
            [[.34,.13,6.37,9.15,.163],[3.46,.09,8.05,10.04,.13],[4.71,.053,9.23,9.81,.054]]],
        duct:[[-3.39,2.18,-.21,.78,.51,.713,.52,.4],[-2.68,2.23,-.18,.84,.717,.814,.55,.13],
            [-.71,2.33,-.11,1.06,.93,.97,.74],[3.76,2.26,-.1,1,1.02,1.012],[5.88,2.26,-.1,.93,.94,.93]],
        crown:[2.7,3.81,7.6,9.05]}
}

// Wingtip and nozzle coordinates are shared by the mesh, lights and flight trails.
const aircraft=[
    {code:'F/A-27',name:'Wraith',role:'Multirole fighter',span:14.2,length:18.9,tip:[6.93,-.06,2.44],jet:[1.072,-.1,7.54,1],trim:0xff702a,
        speed:341,turn:1,gun:'20 mm rotary',muzzles:[[1.39,.19,-4.71]],rate:.061,damage:13,heat:.021,
        weapon:'Vigil',type:'Guided missile',hint:'Balanced tracking against jets and ships.',ammo:6,reach:2340,cone:.932,lock:1.61,cool:1.18,velocity:645,power:118,
        mounts:[[3.515,-.53,.25,3.95],[5.24,-.53,1.65,3.24],[6.88,-.21,2.75,2.86]]},
    {code:'F-39',name:'Talon',role:'Delta interceptor',span:13.2,length:20.8,tip:[6.55,.1,4.71],jet:[0,0,7.82,1.23],trim:0x3eaeed,
        speed:413,turn:.89,gun:'27 mm cannon',muzzles:[[1.42,.14,-4.14]],rate:.121,damage:29,heat:.052,
        weapon:'Lance',type:'Long-range missile',hint:'Lock from 4.1 km and hit fast targets at range.',ammo:4,reach:4100,cone:.956,lock:1.36,cool:1.62,velocity:1050,power:146,
        mounts:[[2.63,-.66,1.65,4.6],[4.84,-.51,3.36,3.93]]},
    {code:'A-12',name:'Bison',role:'Heavy attack jet',span:19.4,length:17.2,tip:[9.62,.39,1.44],jet:[2.08,1.05,5.58,1.06],trim:0xe3b04e,
        speed:288,turn:.81,gun:'30 mm rotary',muzzles:[[.19,-.49,-9.35]],rate:.078,damage:28,heat:.047,
        weapon:'Swarm',type:'Rocket salvo',hint:'Five tracking rockets per salvo deal extra damage to ships.',ammo:4,reach:2020,cone:.903,lock:1.96,cool:1.65,velocity:538,power:29,
        mounts:[[3.26,-.96,.5,3.18],[5.47,-.88,.82,2.95]]},
    {code:'X-08',name:'Shrike',role:'Forward-swept fighter',span:15.4,length:18.9,tip:[7.62,.32,-2.33],jet:[1.072,-.1,7.54,1],trim:0xe3554d,
        speed:364,turn:1.19,gun:'Twin 18 mm',muzzles:[[-2.45,.11,.18],[2.45,.11,.18]],rate:.084,damage:18,heat:.031,
        weapon:'Fork',type:'Twin seeker',hint:'Lock onto two targets at once. Uses one missile per target.',ammo:8,reach:2610,cone:.9,lock:1.72,cool:1.42,velocity:694,power:110,
        mounts:[[2.8,-.55,2.45,3.3],[4.19,-.46,1.76,3.1],[5.69,-.37,.68,2.96],[7.42,.06,-.96,2.78]]},
    {code:'FB-62',name:'Manta',role:'Flying wing',span:24.6,length:15.1,tip:[12.21,.06,4.47],jet:[1.98,.42,3.4,.78],trim:0x73dbce,
        speed:313,turn:.73,gun:'Twin 23 mm',muzzles:[[-2.86,.06,-5.17],[2.86,.06,-5.17]],rate:.138,damage:34,heat:.051,
        weapon:'Hammer',type:'Heavy strike missile',hint:'Climbs before diving. One hit sinks a destroyer.',ammo:4,reach:3040,cone:.929,lock:1.24,cool:2.24,velocity:566,power:228,
        mounts:[[1.24,-.9,-.55,4.42],[2.76,-.71,.38,4.21]]},
    {code:'F-6',name:'Comet',role:'Light dogfighter',span:12.8,length:15.6,tip:[6.26,.23,2.1],jet:[0,-.07,6.8,.94],trim:0xffcd38,
        speed:326,turn:1.31,gun:'Twin 12.7 mm',muzzles:[[-1.49,-.06,-2.94],[1.49,-.06,-2.94]],rate:.048,damage:9,heat:.014,
        weapon:'Dart',type:'Close-range missile',hint:'Rapid locks at wide angles. Best inside 1.7 km.',ammo:6,reach:1700,cone:.816,lock:3.2,cool:.61,velocity:754,power:106,
        mounts:[[2.25,-.49,.2,2.88],[3.59,-.38,1.1,2.66],[4.88,-.35,1.84,2.45]]},
    {code:'XF-71',name:'Razor',role:'High-speed interceptor',span:15.6,length:23.2,tip:[7.74,.48,5.27],jet:[1.28,-.12,8.7,1.18],trim:0x46ccff,
        speed:466,turn:.84,gun:'Twin 16 mm repeaters',muzzles:[[-1.27,-.35,-4.95],[1.27,-.35,-4.95]],rate:.068,damage:15,heat:.028,
        weapon:'Bolt',type:'Railgun',hint:'Instant strike on a green lock. Ships or terrain can block the shot.',ammo:4,reach:3620,cone:.956,lock:1.85,cool:1.82,velocity:0,power:158,
        mounts:[[3.32,-.59,1.7,3.58],[4.88,-.46,3.2,2.82]]},
    {code:'A-44',name:'Kodiak',role:'Armored assault jet',span:21.4,length:18.4,tip:[10.64,.71,1.14],jet:[2.23,.63,4.84,1.07],trim:0xffaa25,
        speed:276,turn:.79,gun:'40 mm autocannon',muzzles:[[0,-.62,-9.86]],rate:.227,damage:52,heat:.089,
        weapon:'Quake',type:'Airburst round',hint:'Hits the target and blasts other enemies within 400Â m of impact.',ammo:4,reach:2210,cone:.904,lock:1.79,cool:2,velocity:551,power:149,
        mounts:[[5.06,-.64,.23,3.34],[7.29,-.43,.74,3.02]]},
    {code:'F-52',name:'Swift',role:'Canard dogfighter',span:11.8,length:16.4,tip:[5.85,.19,3.13],jet:[0,.02,6.55,1.04],trim:0x9bde44,
        speed:349,turn:1.41,gun:'15 mm chain gun',muzzles:[[-1.37,.06,-4.03]],rate:.041,damage:10,heat:.019,
        weapon:'Bloom',type:'Split seeker',hint:'Splits into three seekers. The outer pair hunt nearby targets or converge on the first.',ammo:4,reach:2690,cone:.86,lock:2.23,cool:1.76,velocity:668,power:110,
        mounts:[[2.37,-.58,.47,3.12],[4.23,-.4,2.26,2.87]]},
    {code:'P-31',name:'Marlin',role:'Maritime patrol',span:22.2,length:20.1,tip:[11.04,.93,2.55],jet:[3.6,.36,4.23,.92],trim:0x09ced2,
        speed:309,turn:.88,gun:'Twin 25 mm deck guns',muzzles:[[-1.33,-.21,-4.65],[1.33,-.21,-4.65]],rate:.156,damage:36,heat:.06,
        weapon:'Tide',type:'Sea skimmer',hint:'Tracks aircraft, skims the sea and uses sonar to strike submerged submarines.',ammo:4,reach:2470,cone:.901,lock:1.49,cool:1.61,velocity:598,power:112,
        mounts:[[5.02,-.56,.47,4.27],[7.15,-.17,1.34,3.75]]},
    {code:'EA-19',name:'Cipher',role:'Electronic warfare',span:17.8,length:17.6,tip:[8.83,.24,1.42],jet:[1.46,.23,5.72,.9],trim:0xcb90ff,
        speed:333,turn:1.07,gun:'Twin 19 mm cannons',muzzles:[[-1.59,.05,-3.69],[1.59,.05,-3.69]],rate:.092,damage:21,heat:.037,
        weapon:'Pulse',type:'EMP projector',hint:'Jam a group for 8 s. Fire without a lock to clear incoming missiles within 1.2 km.',ammo:6,reach:2740,cone:.885,lock:1.82,cool:2.24,velocity:0,power:104,
        mounts:[[2.95,-.63,.1,3.54],[4.76,-.42,.23,3.02],[6.29,-.38,.85,2.76]]},
    {code:'FB-90',name:'Atlas',role:'Drone carrier',span:25,length:22.6,tip:[12.42,.26,5.06],jet:[2.26,-.1,7.1,1.13],trim:0xff5540,
        speed:299,turn:.7,gun:'32 mm heavy cannon',muzzles:[[0,-.59,-10.67]],rate:.119,damage:31,heat:.057,
        weapon:'Lynx',type:'Attack drone',hint:'Launches a drone with four cannon bursts. It picks a new target after a kill.',ammo:2,reach:3250,cone:.91,lock:1.48,cool:3.5,velocity:468,power:63,
        mounts:[[5.12,-.69,1.16,4.39]]}
]
let activeJet=aircraft[0]
const hangarKey='afterburn-aircraft-v1'
const models=new Map()
function selectJet(spec){
    stopAudition()
    if(!models.has(spec))models.set(spec,buildJet(assets.titanium,false,spec))
    const next=models.get(spec)
    if(next!==player){
        next.children[0].material.color.copy(player.children[0].material.color)
        player.removeFromParent()
        player=next
        scene.add(player)
        activeJet=spec
        bindAirframe()
    }
    const index=aircraft.indexOf(spec)
    for(const [i,b] of [...$('roster').children].entries())b.setAttribute('aria-pressed',i===index)
    $('airName').textContent=spec.name
    $('airRole').textContent=spec.code+'  /  '+spec.role
    $('airNumber').textContent=String(index+1).padStart(2,'0')+' / '+String(aircraft.length).padStart(2,'0')
    $('airSize').textContent=spec.length+' m length   /   '+spec.span+' m span'
    $('airSpeed').textContent=Math.round(spec.speed*3.6).toLocaleString('en-US')+' km/h'
    $('airTurn').textContent=spec.turn>=1.15?'Agile':spec.turn>=.89?'Balanced':'Steady'
    $('speedScale').style.width=100*spec.speed/Math.max(...aircraft.map(a=>a.speed))+'%'
    $('turnScale').style.width=100*spec.turn/Math.max(...aircraft.map(a=>a.turn))+'%'
    $('airGun').textContent=spec.gun
    $('airWeapon').textContent=spec.ammo+' Ã— '+spec.weapon+'  /  '+spec.type
    $('weaponNote').textContent=spec.hint
    refreshSpeakers()
    $('jetCode').textContent=$('homeCode').textContent=spec.code
    $('jetName').textContent=spec.name
    document.querySelector('#touch [data-key="KeyF"]').textContent=spec.weapon
    zoom=1
    orbitTime=elapsed+2
    try{localStorage.setItem(hangarKey,spec.code)}catch{}
}
function bindAirframe(){
    gearBay=player.getObjectByName('Landing gear')
    hookArm=player.getObjectByName('Arresting hook')
    leftTail=player.getObjectByName('Port stabilator')
    rightTail=player.getObjectByName('Starboard stabilator')
    const [x,y,z,r]=activeJet.jet,[w,h,l]=activeJet.tip
    for(const [i,{flame,burner,nav,light}] of exhausts.entries()){
        const side=i?1:-1
        player.add(nav,flame,burner,light)
        nav.position.set(side*w,h,l)
        burner.visible=!!x||!i
        burner.position.set(side*x,y,z)
        light.position.set(side*x,y,z+.23)
        flame.position.set(side*x,y,z)
        burner.scale.setScalar(r)
        flame.scale.setScalar(r)
    }
}
function initHangar(){
    $('testWeapon').onclick=()=>audition(false)
    $('testGun').onclick=()=>audition(true)
    models.set(activeJet,player)
    let saved
    try{saved=localStorage.getItem(hangarKey)}catch{}
    // Each silhouette shows the wing planform from above.
    const outlines=[
        'M0 2Q4 6 5 21L10 28 11 33 34 53V61L12 65 21 74V79L6 76 0 78',
        'M0 1L4 21 15 29V32L6 31 7 35 29 65V71L5 72 4 78H0',
        'M0 6Q5 6 5 25L39 30V40L7 42 15 45V58L7 60 17 66V72L0 70',
        'M0 2L5 22 16 27V31L8 30 9 43 33 29V37L14 59 10 61 19 71V76L5 74 0 78',
        'M0 14L39 55V60L23 54 17 61 9 55 0 64',
        'M0 5Q5 5 6 21L7 27 30 48V42L33 44V60L29 61 7 49 4 63 15 72V76L0 73',
        'M0 0L5 27 13 37 18 49 30 62 30 71 16 68 18 73 12 72 8 79 2 79 0 74',
        'M0 5Q6 9 5 27L12 29 17 25 18 31 40 37 40 46 17 46 15 65 20 67 20 73 0 73',
        'M0 2L6 19 17 26 16 29 7 28 28 51 28 64 10 65 5 72 4 78H0',
        'M0 4Q5 4 5 24L11 26 16 24 17 29 40 41 40 47 19 42 18 54 11 54 10 43 5 46 4 61 16 68 16 73 3 70 0 79',
        'M0 3L9 21 38 39 38 32 41 32 41 53 38 53 38 46 20 59 23 70 9 64 5 69 0 65',
        'M0 3L6 19 17 24 15 28 7 26 12 30 40 55 40 61 14 53 11 67 5 67 14 73 14 77 0 73'
    ]
    aircraft.forEach((spec,i)=>{
        const b=document.createElement('button')
        b.setAttribute('aria-label',spec.code+' '+spec.name)
        b.title=spec.role
        b.innerHTML='<svg viewBox="-42 0 84 80" aria-hidden="true"><path d="'+outlines[i]+'"/><path transform="scale(-1 1)" d="'+outlines[i]+'"/></svg><span>'+spec.code+'</span><strong>'+spec.name+'</strong>'
        b.onclick=()=>{chime();selectJet(spec)}
        $('roster').append(b)
    })
    selectJet(aircraft.find(j=>j.code===saved)||activeJet)
}

const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.45,70000)
const sunDir=V(.306,.18,-.95).normalize()
let renderer
try {
    renderer=new T.WebGLRenderer({canvas:document.querySelector('#flight'),antialias:true,alpha:false,powerPreference:'high-performance'})
} catch(error) {
    document.getElementById('loading').textContent='WebGL unavailable. Enable graphics acceleration in Chrome or Edge and reload.'
    throw error
}
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.08
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const sun=new T.DirectionalLight(0xffd096,3.55)
sun.castShadow=true
sun.shadow.mapSize.set(1536,1536)
Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:2,far:75})
sun.shadow.normalBias=.019
sun.shadow.bias=-.00013
sun.shadow.camera.updateProjectionMatrix()
const skyLight=new T.HemisphereLight(0xc4defe,0x71889e,.885)
scene.add(sun,sun.target,skyLight)
const fill=new T.DirectionalLight(0xc0e2ff,.62)
fill.position.set(-4,6,3)
scene.add(fill)
scene.fog=new T.FogExp2(0x9eb8cb,.000085)
const assets={},loader=new T.TextureLoader()
const gameTime={value:0}
let pixels,mapSize,player,bandit,cloudLayer,glowTex
const worldWidth=57344
const landTiles=[],terrainIndices=[]
const tileSteps=128
// Keep every perimeter sample so adjacent tiles can change resolution independently.
function tileIndex(step){
    const n=tileSteps,row=n+1,idx=[]
    for(let z=0;z<n;z+=step)for(let x=0;x<n;x+=step){
        const a=z*row+x,b=a+step,d=a+step*row,c=d+step
        if(step===1||(x&&z&&x+step<n&&z+step<n)){
            idx.push(a,d,b,d,c,b)
            continue
        }
        const center=(a+c)/2
        for(const [first,stride,edge] of [[a,row,x===0],[d,1,z+step===n],[c,-row,x+step===n],[b,-1,z===0]]){
            const size=edge?1:step
            for(let k=0;k<step;k+=size)idx.push(center,first+k*stride,first+(k+size)*stride)
        }
    }
    return new T.Uint16BufferAttribute(idx,1)
}
function coastIndex(index,xyz){
    // Swells never uncover the deep part of the seabed.
    const src=index.array,out=new Uint16Array(src.length)
    let n=0
    for(let i=0;i<src.length;i+=3){
        const a=src[i],b=src[i+1],c=src[i+2]
        if(xyz[a*3+1]<-6&&xyz[b*3+1]<-6&&xyz[c*3+1]<-6)continue
        out[n++]=a;out[n++]=b;out[n++]=c
    }
    return n>.89*src.length?index:new T.Uint16BufferAttribute(out.subarray(0,n),1)
}
function updateTerrain(){
    for(const tile of landTiles){
        const dx=camera.position.x-tile.position.x,dz=camera.position.z-tile.position.z
        const d=Math.max(0,Math.abs(dx)-2048)**2+Math.max(0,Math.abs(dz)-2048)**2
        tile.visible=d<23500**2
        if(!tile.visible)continue
        const level=quality<.65?(d<1850**2?0:d<3600**2?2:d<6900**2?3:4):
            (d<3600**2?0:d<5300**2?1:d<8800**2?2:d<14300**2?3:4)
        const index=tile.userData.levels[level]
        if(tile.geometry.index!==index)tile.geometry.setIndex(index)
    }
}
function terrain(x,z,floor=0) {
    const u=(x/worldWidth+.5)*(mapSize-1),v=(z/worldWidth+.5)*(mapSize-1)
    if(u<0||v<0||u>=mapSize-1||v>=mapSize-1)return 0
    const k=Math.floor(u)+Math.floor(v)*mapSize
    const fx=u%1,fz=v%1
    return Math.max(floor,8*((pixels[k]*(1-fx)+pixels[k+1]*fx)*(1-fz)+(pixels[k+mapSize]*(1-fx)+pixels[k+mapSize+1]*fx)*fz)-180)
}
function canvasTex(size,draw){
    const c=document.createElement('canvas')
    c.width=c.height=size
    draw(c.getContext('2d'),size)
    return new T.CanvasTexture(c)
}
function glow(color,size,opacity=1) {
    const sprite=new T.Sprite(new T.SpriteMaterial({map:glowTex,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
    sprite.scale.setScalar(size)
    return sprite
}
const weather={storm:0,rain:0,wind:0,strike:0}
const skyUniforms={storm:{value:0},dusk:{value:0},flash:{value:0},boltDir:{value:V()},drift:{value:0},
    night:{value:0},bearingSun:{value:.312},daylight:{value:1}}
let shower,bolt,boltAge=2,nextBolt=0
function createWeather(){
    // Recycle each pair of vertices in a cube surrounding the camera.
    const seeds=[],tips=[]
    for(let i=0;i<3100;i++){
        const x=Math.random(),y=Math.random(),z=Math.random()
        seeds.push(x,y,z,x,y,z)
        tips.push(0,1)
    }
    const rainGeo=new T.BufferGeometry()
    rainGeo.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
    rainGeo.setAttribute('tip',new T.Float32BufferAttribute(tips,1))
    shower=new T.LineSegments(rainGeo,new T.ShaderMaterial({
        uniforms:{travel:{value:V()},velocity:{value:V()},amount:{value:0}},
        transparent:true,depthWrite:false,
        vertexShader:`
        uniform vec3 travel,velocity;
        uniform float amount;
        attribute float tip;
        varying float alpha;
        void main(){
            vec3 p=mod(position*86.+travel-cameraPosition,86.)-43.;
            float d=length(p);
            alpha=amount*(.17+.25*position.y)*smoothstep(2.,11.,d)*(1.-smoothstep(28.,43.,d))*(1.-.93*tip);
            p+=tip*velocity*(.003+.004*position.z);
            gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
        }`,
        fragmentShader:`varying float alpha;
        void main(){gl_FragColor=vec4(.81,.9,1.,alpha);}`
    }))
    shower.frustumCulled=false
    shower.renderOrder=5
    shower.visible=false
    bolt=mesh(scene,new T.BufferGeometry(),new T.ShaderMaterial({
        uniforms:{flash:skyUniforms.flash},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
        vertexShader:`varying vec2 st;
        void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 st; uniform float flash;
        void main(){
            float d=abs(st.x);
            vec3 core=vec3(1.)*(1.-smoothstep(0.,.105,d));
            vec3 aura=vec3(.32,.49,1.)*pow(max(0.,1.-d),3.);
            gl_FragColor=vec4(core+aura,flash*st.y);
        }`
    }))
    bolt.frustumCulled=false
    bolt.renderOrder=4
    bolt.visible=false
    scene.add(shower)
}
function lightningStrike(){
    const dir=camera.getWorldDirection(V())
    dir.y=0
    dir.normalize().applyAxisAngle(V(0,1,0),(Math.random()>.5?1:-1)*(.18+Math.random()*.27))
    const p=camera.position.clone().addScaledVector(dir,4650)
    const floor=terrain(p.x,p.z)
    p.y=Math.max(2500,camera.position.y+1150)
    skyUniforms.boltDir.value.subVectors(p,camera.position).normalize()
    const right=V(-dir.z,0,dir.x),verts=[],uv=[],index=[]
    function fork(point,steps,dx,dy,width){
        const q=point.clone()
        let previous
        for(let i=0;i<=steps;i++){
            const k=verts.length/3
            for(const sign of [-1,1]){
                verts.push(q.x+sign*right.x*width,q.y,q.z+sign*right.z*width)
                uv.push(sign,(1-i/steps)*.86+.14)
            }
            if(i)index.push(previous,previous+1,k,previous+1,k+1,k)
            previous=k
            if(steps>30&&i%11===3&&i<steps*.8)fork(q,15,(Math.random()>.5?1:-1)*dy*.67,dy*.74,23)
            q.addScaledVector(right,dx+(Math.random()-.5)*dy*1.87)
            q.y-=dy
        }
    }
    fork(p,62,3,(p.y-floor)/62,42)
    bolt.geometry.dispose()
    const g=bolt.geometry=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    boltAge=0
    nextBolt=8+Math.random()*7
    weather.strike++
}
const clearLight=new T.Color(0xffd096),lateLight=new T.Color(0xffab69),stormLight=new T.Color(0xc9e1ff)
const clearHaze=new T.Color(0x9eb8cb),stormHaze=new T.Color(0x778893)
const noonLight=new T.Color(0xfff3d9),moonLight=new T.Color(0x98c4ff),blueHaze=new T.Color(0x263e5b),copperHaze=new T.Color(0xe49471)
let localHour=16.9,lastExposure=-1
function skyClock(){
    // One day in 480 simulation seconds, with a shorter night for combat visibility.
    const t=((mode==='air'?flight.clock:327)%480+480)%480
    const hour=t<360?6+t/30:(18+(t-360)/10)%24
    localHour=({dawn:6.18,noon:12,sunset:17.87,night:22})[lighting]??hour
    const phase=(localHour-6)*PI/12,altitude=Math.sin(phase)
    const ease=x=>clamp(x)**2*(3-2*clamp(x))
    const night=skyUniforms.night.value=1-ease((altitude+.36)/.43)
    const late=skyUniforms.dusk.value=(1-ease((Math.abs(altitude)-.04)/.38))*(1-night)
    const sunUp=skyUniforms.daylight.value=ease((altitude+.09)/.19)
    const azimuth=skyUniforms.bearingSun.value=.61+(phase-PI)
    const high=Math.max(0,altitude)*.79
    // A single moving key light takes over as the moon rises.
    const az=azimuth+night*1.7,el=high+.037+night*.29
    sunDir.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el))
    return night
}
function timeLabel(){
    const m=Math.floor(localHour*60)
    return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
}
function updateWeather(dt){
    const combat=mode==='air'&&flight.phase==='combat'
    const recovery=mode==='air'&&['return','approach','trapped','pattern','final','rescue'].includes(flight.phase)
    const age=combat?flight.time-flight.spawnTime:0
    const front=flight.adventure?adventureWeather():flight.wave===1 ? .54*clamp((age-3)/7) : flight.wave===2 ? 1 : .42
    const s=weather.storm=combat||recovery?smooth(weather.storm,combat?front:0,recovery ? .55 : .42,dt):0
    const night=skyClock(),late=skyUniforms.dusk.value
    skyUniforms.storm.value=s
    weather.rain=clamp((s-.44)/.51)
    weather.wind=clamp(.08+.96*s)
    if(!reduced)skyUniforms.drift.value+=dt*(4+21*weather.wind)
    cloudLayer.position.x=1100*Math.sin(skyUniforms.drift.value/1100)
    if(cloudLayer.userData.low!==(quality<.65)){
        cloudLayer.userData.low=quality<.65
        cloudLayer.children.forEach((c,i)=>c.visible=i>=106||quality>=.65||i%3===0)
    }
    shower.visible=!reduced&&weather.rain>.01
    shower.geometry.setDrawRange(0,quality<.65?1700:quality<.9?3600:6200)
    if(shower.visible){
        const uniforms=shower.material.uniforms
        uniforms.amount.value=weather.rain
        uniforms.velocity.value.set(15*weather.wind,-22,6*weather.wind)
        uniforms.travel.value.addScaledVector(uniforms.velocity.value,dt)
        uniforms.velocity.value.addScaledVector(ahead,-flight.speed)
    }
    if(!combat||s<.63||reduced)nextBolt=1.35
    else if((nextBolt-=dt)<=0)lightningStrike()
    boltAge=combat?boltAge+dt:2
    bolt.visible=boltAge<.8
    const flash=skyUniforms.flash.value=bolt.visible?Math.sin(PI*clamp(boltAge/.8)**.48)**2:0
    sun.color.copy(clearLight).lerp(noonLight,clamp((sunDir.y-.24)*2)).lerp(lateLight,late).lerp(stormLight,s).lerp(moonLight,night)
    sun.intensity=(3.55-2.99*s)*(1-.82*night-.34*late)+.55*flash
    skyLight.intensity=(.885-.18*s)*(1-.79*night-.22*late)+.32*flash
    fill.intensity=(.62-.18*s)*(1-.88*night)
    scene.fog.color.copy(clearHaze).lerp(copperHaze,late*.56).lerp(stormHaze,s).lerp(blueHaze,night)
    scene.fog.density=.000085+.000091*s
    const exposure=1-.88*night-.33*late
    if(Math.abs(exposure-lastExposure)>.012||exposure!==lastExposure&&(night===1||exposure===1)){
        lastExposure=exposure
        for(const [mat,intensity] of reflective)mat.envMapIntensity=exposure*intensity
        mirrorMode=null
    }
}
const commonGL=`
uniform vec3 sun;
uniform sampler2D sky,noiseTex;
uniform float storm,flash,dusk,drift,night,bearingSun,daylight;
uniform vec3 boltDir;
varying vec3 pos;
vec3 atmosphere(vec3 eye){
    float k=max(0.,dot(eye,sun));
    float a=atan(eye.x,-eye.z);
    float b=asin(clamp(eye.y,-1.,1.));
    float elevation=b-.085+dusk*.065;
    vec2 uv=vec2(.612+(a-bearingSun)/6.283185, .5+elevation/3.14159);
    // Keep the panorama seam from selecting the coarsest mip level when flying south.
    float wrapBias=fwidth(uv.x)>.5?-12.:0.;
    vec3 color=texture2D(sky,vec2(uv.x,max(.513,uv.y)),wrapBias).rgb;
    color=clamp((color-.54)*1.28+.508,0.,1.);
    color*=mix(vec3(1.09,.83,.7),vec3(.56,.842,1.02),smoothstep(.015,.40,b));
    color+=vec3(.055,.045,.03)*pow(k,14.);
    color+=vec3(1.,.47,.15)*(.75*pow(k,675.)+.25*pow(k,132.));
    vec3 fog=mix(vec3(.69,.75,.81),vec3(.88,.694,.576),smoothstep(-.026,.125,b));
    fog+=vec3(.234,.082,-.018)*pow(k,10.);
    vec3 skyColor=mix(fog,color,smoothstep(.114,.167,elevation+.085));
    vec3 evening=mix(vec3(.99,.46,.22),vec3(.52,.29,.38),smoothstep(.0,.24,b));
    evening=mix(evening,vec3(.072,.155,.31),smoothstep(.12,.74,b));
    skyColor=mix(skyColor,evening*(.73+.36*color)+vec3(.61,.25,.035)*pow(k,22.),dusk*.83);
    skyColor+=daylight*vec3(1.,.83,.48)*(smoothstep(.99995,.99999,k)+.32*pow(k,580.));
    if(night>.001){
        vec3 dark=mix(vec3(.17,.262,.37),vec3(.013,.037,.096),smoothstep(-.05,.57,b));
        dark+=color*vec3(.031,.049,.073)+vec3(.14,.215,.297)*pow(k,42.);
        dark+=vec3(.73,.87,.99)*(smoothstep(.99989,.99997,k)+.42*pow(k,730.));
        if(b>.09){
            vec3 cell=eye*264.;
            vec3 h=fract(floor(cell)*vec3(.1031,.103,.0973));
            h+=dot(h,h.yxz+33.33);
            float seed=fract((h.x+h.y)*h.z);
            float star=(1.-smoothstep(.0,.31,length(fract(cell)-.5)))*smoothstep(.93,1.,seed);
            dark+=vec3(.82,.91,1.)*star*smoothstep(.09,.5,b);
        }
        skyColor=mix(skyColor,dark,night);
    }
    if(storm>.001){
        // Project two wind-sheared noise layers onto the cloud base above the islands.
        vec2 p=(cameraPosition.xz+eye.xz*max(850.,3900.-cameraPosition.y)/max(.08,eye.y)-vec2(drift,.36*drift))/47000.;
        float shade=texture2D(noiseTex,p).b*.79+texture2D(noiseTex,3.4*p+drift*.000046).b*.21;
        float cloud=smoothstep(.16,.68,shade+.08*storm)*smoothstep(.025,.24,eye.y);
        vec3 grey=mix(vec3(.545,.628,.703),vec3(.188,.254,.346),cloud);
        grey+=.32*vec3(1.,.925,.818)*pow(k,26.)*(1.-cloud);
        grey*=mix(vec3(1.),vec3(.18,.258,.36),night);
        grey+=vec3(.51,.64,.85)*flash*pow(max(dot(eye,boltDir),0.),26.);
        skyColor=mix(skyColor,grey,storm*(.84+cloud*.16));
    }
    return skyColor;
}
vec3 haze(vec3 col,vec3 dir, float dist) {
    vec3 fog=vec3(.598,.716,.814);
    float k=pow(max(0.,dot(sun,dir)),12.);
    fog+=k*vec3(.31,.128,-.002);
    fog=mix(fog,vec3(.47,.547,.612)+.09*k,storm);
    fog+=dusk*vec3(.14,-.107,-.276);
    fog=mix(fog,vec3(.126,.203,.309)+.053*k,night);
    fog+=vec3(.23,.31,.48)*flash*pow(max(dot(dir,boltDir),0.),30.);
    float path=dist*(.000104+.000072*storm)*max(.68,1.12-max(pos.y,0.)*.00021);
    return mix(col,fog,1.-exp(-path*pow(path,.24)));
}
`
function worldMaterial(body,options={}) {
    return new T.ShaderMaterial({
        uniforms:{...skyUniforms,sun:{value:sunDir},sky:{value:assets.sky},noiseTex:{value:assets.swell},alpine:{value:assets.alpine},coast:{value:assets.coast},stone:{value:assets.rock},time:gameTime,shadeMap:{value:shadeMap},shadeCenter:{value:shadeCenter}},
        vertexShader:`varying vec3 pos;
        void main(){pos=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
        fragmentShader:commonGL+`
        uniform sampler2D stone,coast,alpine,shadeMap;
        uniform vec2 shadeCenter;
        uniform float time;
        void main(){
            vec3 ray=pos-cameraPosition;
            vec3 dir=normalize(ray);
            vec2 uv=pos.xz/${worldWidth}.+.5;
            uv.y=1.-uv.y;
            `+body+`}`,...options})
}
function createWorld(){
    createWeather()
    const sky=mesh(scene,new T.SphereGeometry(57000,44,32),worldMaterial(`gl_FragColor=vec4(atmosphere(dir),1.);`,{side:T.BackSide,depthWrite:false}))
    sky.name='Sky'
    sky.renderOrder=3
    createOcean()
    const c=document.createElement('canvas')
    c.width=c.height=mapSize=assets.coast.image.width
    const ctx=c.getContext('2d')
    ctx.drawImage(assets.coast.image,0,0)
    const rgba=ctx.getImageData(0,0,mapSize,mapSize).data
    pixels=new Uint8Array(mapSize*mapSize)
    for(let i=0;i<pixels.length;i++)pixels[i]=rgba[i*4]
    gradeAirfields()
    // The terrain atlas stores vegetation, directional exposure and grade.
    const rock=worldMaterial(`
        vec3 site=texture2D(stone,uv).rgb;
        vec2 p=pos.xz;
        float d=length(ray);
        vec3 zone=texture2D(noiseTex,p*.00096).rgb-.5;
        vec3 ridge=texture2D(alpine,(p+pos.y*vec2(.21,-.62)+zone.rb*48.)/893.).rgb;
        vec3 ground=texture2D(alpine,(p+pos.y*vec2(.47,.74))/287.).rgb;
        vec3 detail=texture2D(alpine,mat2(.8,.6,-.6,.8)*(p+pos.y*.43)/71.).rgb;
        float fine=detail.g-.5;
        float altitude=pos.y+zone.b*131.+(ground.r-.5)*70.+fine*25.;
        float forest=smoothstep(.14,.79,site.r+zone.r*.23+fine*.45);
        float slope=site.b+zone.g*.17+(ground.r-.5)*.46+fine*.22;
        float cold=smoothstep(16700.,21200.,-p.y);
        float lava=1.-smoothstep(-21500.,-18300.,p.x);
        float snow=smoothstep(975.-cold*906.,1250.-cold*905.,altitude-slope*212.)*(1.-lava);
        float crag=smoothstep(.36,.74,slope+smoothstep(530.,930.,altitude)*.29+lava*.51);
        // Vertical bedding runs along the cliffs. Shorter-scale fractures break up the strata.
        vec2 face=vec2(p.x+p.y*.78,pos.y+p.y*.14-p.x*.11)+zone.br*35.+(ridge.r-.5)*10.;
        float strata=texture2D(alpine,face/214.).r-.5;
        float fracture=texture2D(alpine,vec2(p.y-p.x*.66,pos.y+p.x*.13)/59.).r-.5;
        vec3 stoneTint=mix(vec3(.224,.24,.243),vec3(.541,.483,.395),clamp(.47+zone.r*.71+ground.r*.29,0.,1.));
        stoneTint*=clamp(1.+1.48*strata+.83*fracture+.62*(ground.r-.5)+.82*(ridge.r-.5),.19,1.78);
        stoneTint*=1.-.42*lava;
        vec3 grass=mix(vec3(.167,.242,.114),vec3(.46,.436,.225),clamp(ground.g+zone.b*.65-.075,0.,1.));
        grass*=max(.3,1.+.78*(ground.g-.5)+.77*fine+.52*(detail.r-.5));
        vec3 trees=mix(vec3(.057,.132,.078),vec3(.218,.307,.12),.42+zone.g*.67+.24*ground.g);
        trees*=clamp(.14+ground.b*1.21+ridge.b*1.31,.33,1.72);
        vec3 col=mix(grass,trees,forest*.96);
        col=mix(col,stoneTint,crag*(1.-.64*forest));
        col=mix(col,vec3(.811,.869,.91)*(.85+.26*ground.r+.19*fine),snow);
        float beach=1.-smoothstep(1.,18.,pos.y+12.*fine+4.*zone.b);
        col=mix(col,mix(vec3(.61,.534,.385)*(.72+.53*detail.g),stoneTint,clamp(site.b*1.74+lava,0.,1.)),beach);
        col*=.69+.31*smoothstep(.1,5.,pos.y+fine*6.);
        float shadow=texture2D(shadeMap,(p-shadeCenter)/3072.+.5).r*(1.-smoothstep(820.,1210.,d));
        col*=1.-shadow*vec3(.49,.44,.33)*(1.-storm*.35);
        float exposure=clamp(.48+site.g*1.06,.46,1.49);
        vec3 ambient=mix(vec3(.83,.932,1.08),vec3(1.18,1.035,.86),site.g);
        col*=mix(ambient*exposure,vec3(.655,.743,.807)*(.62+.66*site.g),storm);
        col*=mix(vec3(1.),vec3(1.02,.74,.64),dusk)*mix(vec3(1.),vec3(.226,.32,.49),night);
        col+=vec3(.19,.229,.268)*flash*pow(max(0.,dot(dir,boltDir)),12.);
        gl_FragColor=vec4(haze(col,dir,d),1.);
    `)
    for(const k of [1,2,4,8,16])terrainIndices.push(tileIndex(k))
    const row=tileSteps+1
    for(let i=0;i<14;i++)for(let j=0;j<14;j++){
        const x=(i-6.5)*4096,z=(j-6.5)*4096
        const xyz=new Float32Array(row*row*3)
        let high=0
        for(let k=0;k<row*row;k++){
            const a=32*(k%row)-2048,b=32*Math.floor(k/row)-2048
            const h=terrain(x+a,z+b,-28)
            high=Math.max(high,h)
            xyz[3*k]=a;xyz[3*k+1]=h;xyz[3*k+2]=b
        }
        if(!high)continue
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.BufferAttribute(xyz,3))
        g.boundingSphere=new T.Sphere(V(0,high*.5,0),Math.hypot(2897,high*.5+28))
        const tile=mesh(scene,g,rock,x,0,z)
        tile.userData.levels=terrainIndices.map(index=>coastIndex(index,xyz))
        tile.layers.enable(1)
        landTiles.push(tile)
        tileGrid[i*14+j]=xyz
    }
    ctx.drawImage(assets.rock.image,0,0)
    createScenery(ctx.getImageData(0,0,mapSize,mapSize).data)
    cloudLayer=new T.Group()
    scene.add(cloudLayer)
    const quad=new T.PlaneGeometry(1,1)
    const cloudMaterial=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{...skyUniforms,map:{value:assets.vapor},sun:{value:sunDir}},
        vertexShader:`
        varying vec2 st;
        varying vec3 aim;
        void main(){
            st=uv;
            vec3 center=modelMatrix[3].xyz;
            aim=center-cameraPosition;
            vec3 right=normalize(cross(aim,vec3(0.,1.,0.)));
            vec3 up=normalize(cross(right,aim));
            vec3 p=center+right*position.x*modelMatrix[0].x+up*position.y*modelMatrix[1].y;
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader:`
        varying vec2 st;
        varying vec3 aim;
        uniform sampler2D map;
        uniform vec3 sun,boltDir;
        uniform float storm,flash,dusk,night;
        void main(){
            vec4 puff=texture2D(map,st);
            float d=length(aim);
            float tint=pow(max(0.,dot(normalize(aim),sun)),8.);
            vec3 rgb=mix(vec3(.44,.54,.68),vec3(1.14,1.06,.963),puff.r);
            rgb+=vec3(.25,.105,.012)*tint;
            rgb=mix(rgb,vec3(.73,.804,.876)+vec3(.29,.127,0.)*tint,smoothstep(1000.,22500.,d)*.84);
            rgb*=mix(vec3(1.),vec3(.56,.62,.697),storm);
            rgb*=mix(vec3(1.),vec3(.97,.67,.53),dusk)*mix(vec3(1.),vec3(.137,.208,.31),night);
            rgb+=dusk*vec3(.22,.087,.035)*tint;
            rgb+=vec3(.39,.48,.704)*flash*pow(max(dot(normalize(aim),boltDir),0.),21.);
            gl_FragColor=vec4(rgb,puff.a*(.73+.13*storm)*smoothstep(475.,2250.,d));
        }`})
    const quads=[]
    for(let i=0;i<4;i++){
        const geo=quad.clone()
        const coords=geo.attributes.uv
        for(let j=0;j<4;j++)coords.setXY(j,(i%2+coords.getX(j))*.5,(Math.floor(i/2)+coords.getY(j))*.5)
        quads.push(geo)
    }
    let seed=109
    const rand=()=>((seed=(seed*16807)%2147483647)/2147483647)
    function cloud(x,y,z,l,h){
        const c=mesh(cloudLayer,quads[Math.floor(rand()*4)],cloudMaterial,x,y,z)
        c.scale.set(l,h,l)
    }
    for(let i=0;i<106;i++){
        const a=rand()*6.28,r=13600+rand()*11800
        cloud(Math.sin(a)*r,1010+rand()*1950,Math.cos(a)*r,3900+rand()*5700,870+rand()*1900)
    }
    for(let i=0;i<42;i++) {
        const x=rand()*25000-12500,z=rand()*24000-12000
        if(Math.abs(x)<2800&&z>0)continue
        cloud(x,rand()*1540+680,z,1260+2900*rand(),564+rand()*640)
    }
    cloud(-2790,665,210,2200,670)
    cloud(3220,858,-2000,3040,1010)
    cloud(1830,535,2360,1840,360)
}
function lightJet(){
    updateTerrain()
    updateScenery()
    scene.getObjectByName('Sky').position.copy(camera.position)
    sun.target.position.copy(player.position)
    sun.position.copy(player.position).addScaledVector(sunDir,30)
    sun.position.y+=6
    reflectCoast()
}
async function prepare() {
    await Promise.all(Object.entries(images).map(async ([name,url])=>{assets[name]=await loader.loadAsync(url)}))
    assets.sky.wrapS=T.RepeatWrapping
    const dome=canvasTex(1024,(ctx,n)=>{
        ctx.canvas.height=n/2
        ctx.drawImage(assets.sky.image,0,0,n,n/2)
    })
    dome.mapping=T.EquirectangularReflectionMapping
    dome.colorSpace=T.SRGBColorSpace
    scene.environment=dome
    assets.titanium.colorSpace=T.SRGBColorSpace
    assets.titanium.anisotropy=8
    assets.swell.wrapT=assets.swell.wrapS=T.RepeatWrapping
    assets.breakers.wrapT=assets.breakers.wrapS=T.RepeatWrapping
    assets.froth.wrapT=assets.froth.wrapS=T.RepeatWrapping
    assets.froth.anisotropy=2
    assets.alpine.wrapT=assets.alpine.wrapS=T.RepeatWrapping
    assets.alpine.anisotropy=2
    glowTex=canvasTex(128,(ctx,s)=>{
        const g=ctx.createRadialGradient(64,64,0,64,64,64)
        for(const [x,a] of [[0,1],[.055,.94],[.18,.44],[.4,.12],[.77,.025],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+a+')')
        ctx.fillStyle=g
        ctx.fillRect(0,0,s,s)
    })
    createWorld()
    player=buildJet(assets.titanium)
    bandit=buildJet(assets.titanium,true)
    scene.add(player)
}

// Keep the surface, its lighting and the fleet's wakes on the same moving waves.
const swellGL=`
uniform sampler2D breakers,surf;
uniform float time;
const mat2 crossSea=mat2(.806,.592,-.592,.806);
vec3 band(vec2 p,float span,float speed){
    vec2 flow=vec2(.92,.392)*time*speed;
    return (texture2D(breakers,(p-flow)/span).rgb-.502)*7.5;
}
vec3 swell(vec2 p,out vec4 shore){
    vec3 a=band(p,1220.,13.4);
    vec3 b=band(crossSea*p,398.,7.7);
    vec3 sea=vec3(.051*a.xy+.058*(b.xy*crossSea),a.z*.66+b.z*.235);
    // Map channels are metres offshore and the seaward normal of the actual mesh.
    vec3 bank=texture2D(surf,vec2(p.x,-p.y)/(32.*1793.)+.5).rgb*255.;
    shore=vec4(bank.r-63.,(bank.gb-128.)/127.,0.);
    if(shore.x<154.){
        // Refraction turns crests parallel to the beach. Shorter waves slow in the shallows.
        float shallow=1.-smoothstep(0.,136.,shore.x);
        float k=.092+.035*shallow;
        float phase=(.092+.021*shallow)*shore.x+1.07*time+dot(p,vec2(.009,-.006));
        phase+=.68*sin(dot(p,vec2(.027,.015))-.52*time)+.49*a.z+.215*b.z;
        shore.w=phase;
        float c=cos(phase),s=sin(phase);
        float height=.79*c+.23*(2.*c*c-1.);
        vec2 slope=shore.yz*k*s*(.79+.92*c);
        float lift=(1.-smoothstep(63.,154.,shore.x))*clamp(1.08+.28*a.z,.45,1.64);
        sea=sea*(1.-.68*shallow)+vec3(slope,height)*lift;
    }
    return sea*(1.+1.16*storm);
}
`
const foamGL=`
uniform sampler2D froth;
// Pair short, overlapping drift cycles so a varying current cannot stretch the foam forever.
float foamFilm(vec2 p,vec2 current,float seconds){
    float a=fract(seconds/5.),b=fract(a+.5);
    float f=texture2D(froth,(p-5.*a*current)/74.).r;
    float g=texture2D(froth,(p-5.*b*current)/61.+.37).r;
    return mix(g,f,1.-abs(a*2.-1.));
}
`
const seaMirror=new T.PerspectiveCamera(),reflection=new T.WebGLRenderTarget(640,360)
const reflectMatrix=new T.Matrix4(),seaHit=new T.Vector4(0,0,0,0)
let ocean,mirrorMode
const waterIndices=[]
function createOcean(){
    // Tight geometry under the jet, with a continuous falloff to the horizon.
    const grid=new T.PlaneGeometry(216,216,216,216).rotateX(-PI/2)
    const vertex=grid.attributes.position
    for(let i=0;i<vertex.count;i++){
        const x=vertex.getX(i),z=vertex.getZ(i)
        const d=Math.max(Math.abs(x),Math.abs(z))/108
        const k=2.7+5.7*d*d+568*d**19
        vertex.setXYZ(i,x*k,0,z*k)
    }
    // Match the grid spacing to the swells that can still be seen from this altitude.
    waterIndices.push(grid.index)
    for(const step of [2,4,6]){
        const indices=[]
        for(let i=0;i<216;i+=step)for(let j=0;j<216;j+=step){
            const a=i*217+j,b=a+step,c=a+217*step
            indices.push(a,c,b,b,c,c+step)
        }
        waterIndices.push(new T.Uint16BufferAttribute(indices,1))
    }
    const surface=new T.ShaderMaterial({
        uniforms:{...skyUniforms,sun:{value:sunDir},sky:{value:assets.sky},noiseTex:{value:assets.swell},
            breakers:{value:assets.breakers},surf:{value:assets.surf},froth:{value:assets.froth},time:gameTime,
            mirrorMap:{value:reflection.texture},reflectVP:{value:reflectMatrix},impact:{value:seaHit},fine:{value:true}},
        vertexShader:'uniform float storm;'+swellGL+`
        varying vec3 pos;
        void main(){
            vec2 p=position.xz+floor(cameraPosition.xz/2.7)*2.7;
            vec4 shore;
            float h=swell(p,shore).z*(1.-smoothstep(460.,1650.,length(position.xz)));
            pos=vec3(p.x,h,p.y);
            gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
        fragmentShader:commonGL+swellGL+foamGL+`
        uniform sampler2D mirrorMap;
        uniform mat4 reflectVP;
        uniform vec4 impact;
        uniform bool fine;
        void main(){
            vec3 ray=pos-cameraPosition;
            float d=length(ray);
            vec3 dir=ray/d;
            vec2 p=pos.xz;
            vec4 bank;
            vec3 sea=swell(p,bank);
            float shelf=1.-smoothstep(-12.,190.,bank.x);
            float breaking=1.-smoothstep(39.,119.+storm*20.,bank.x);
            vec3 chops=band(p+sea.xy*3.,71.,3.2);
            vec3 ripple=vec3(0.),cap=vec3(0.);
            if(fine||d<450.)ripple=band(crossSea*p+chops.xy*.065,11.,1.21)*(fine?1.:1.-smoothstep(270.,450.,d));
            if(fine&&d<160.)cap=band(p,2.3,.57)*(1.-smoothstep(85.,160.,d));
            vec3 streak=texture2D(noiseTex,p*.00034-vec2(.002,.0006)*time).rgb-.5;
            float wind=clamp(.97+streak.b*.55+storm*.82,.52,2.1);
            vec2 slope=sea.xy+wind*(chops.xy*.079+.065*(ripple.xy*crossSea)+cap.xy*.041);
            slope+=(wind*.078)*(texture2D(noiseTex,p*.00148+time*vec2(-.003,.001)).rg-.5);
            float ring=0.,pool=0.;
            if(impact.w!=0.){
                vec2 delta=p-impact.xy;
                float r=length(delta),age=impact.z;
                float edge=r-11.-age*29.+(sea.z+chops.z*.45)*(1.+age);
                ring=exp(-abs(edge)*.12)*(1.-smoothstep(.5,5.,age));
                pool=exp(-r*.025)*(1.-smoothstep(0.,5.,age));
                slope+=delta/max(1.,r)*ring*sin(edge*.64)*.36;
            }
            vec3 n=normalize(vec3(slope.x,1.,slope.y));
            float incidence=clamp(dot(-dir,n),0.,1.);
            float fres=.023+.977*pow(1.-incidence,5.);
            float facing=clamp(-dir.y,0.,1.);
            fres=mix(fres,.023+.977*pow(1.-facing,5.),.16);
            vec3 reflected=reflect(dir,n);
            vec3 skyColor=atmosphere(vec3(reflected.x,max(.02,reflected.y),reflected.z));
            // The flat-plane projection gives the reflection's centre. Wave slopes break it up.
            vec4 clip=reflectVP*vec4(p.x,0.,p.y,1.);
            vec2 st=.5+.5*clip.xy/max(.01,clip.w);
            vec2 bend=vec2(dot(slope,vec2(-dir.z,dir.x)),dot(slope,dir.xz));
            st+=bend*vec2(.103,.225)*clamp(1.12-facing,.2,1.);
            vec4 shore=texture2D(mirrorMap,st);
            vec2 margin=min(st,1.-st);
            float inFrame=smoothstep(.0,.055,min(margin.x,margin.y))*step(.0,clip.w);
            skyColor=mix(skyColor,shore.rgb,inFrame*shore.a*.94);
            // Deep absorption, upward scattering from the shoals, and windward faces.
            float crest=sea.z/(1.+1.16*storm);
            float scatter=clamp(.49+crest*.22+dot(slope,vec2(-.55,1.65))+streak.b*.36,0.,1.);
            vec3 body=mix(vec3(.009,.098,.17),vec3(.019,.243,.303),scatter);
            body=mix(body,vec3(.013,.302,.317)+scatter*vec3(.09,.245,.196),shelf*.96);
            body+=vec3(.054,.147,.11)*breaking*max(0.,crest);
            body*=vec3(.93,1.,1.03)-storm*vec3(.16,.33,.32);
            body*=mix(vec3(1.),vec3(.21,.256,.39),night);
            float reflectionWeight=clamp(.062+fres*.78+.072*(1.-facing),.05,.86);
            vec3 water=mix(body,skyColor*vec3(.83,.94,1.),reflectionWeight);
            // Break the sun path into sharp glints over a broader reflection.
            vec3 h=normalize(sun-dir);
            float spec=max(0.,dot(n,h));
            float spread=clamp(d*.00018,.0,.85);
            float glint=pow(spec,mix(1380.,230.,spread))*(2.55-spread*2.34)+.31*pow(spec,106.);
            glint+=.068*pow(max(0.,h.y),37.);
            water+=mix(vec3(1.,.819,.563),vec3(.28,.42,.63),night)*glint*(1.-.98*storm)*(1.-.85*shore.a*inFrame);
            water+=flash*vec3(.34,.42,.55)*pow(max(0.,dot(reflected,boltDir)),22.);
            vec2 current=mix(vec2(3.1,1.32),-bank.yz*5.2,breaking);
            float film=foamFilm(p+sea.xy*5.+chops.xy*.21,current,time);
            float spray=texture2D(froth,(p-vec2(1.9,.7)*time)/16.+chops.xy*.016).r;
            float lace=(film-.5)*1.44+(spray-.5)*.77;
            // An advancing lip collapses into a longer tail of thinning, torn foam.
            float age=fract(bank.w*.159155+.155+.027*chops.z+.023*lace);
            float lip=smoothstep(.054,.14,age)*(1.-smoothstep(.156,.279,age));
            float tail=smoothstep(.142,.23,age)*(1.-smoothstep(.23,.72,age));
            float sets=sin(dot(p,vec2(-.026,.034))+.75*time+.6*crest);
            float strength=clamp(.6+.15*crest+.24*sets+.91*streak.r+.21*storm,.12,1.);
            float foam=breaking*strength*(.85*lip+.51*tail);
            float swash=1.-smoothstep(-2.,max(1.,7.+5.*crest+2.*chops.z+4.*lace),bank.x);
            foam=max(foam,.51*swash);
            // Filter subpixel crests into the average coverage of the surf zone.
            float footprint=fwidth(bank.x);
            foam=mix(foam,breaking*(.1+.23*strength),smoothstep(3.,31.,footprint));
            // Wind tears the tops from steep, windward faces. Leave gaps between whitecaps.
            float ridge=crest+.33*chops.z+.128*ripple.z+.5*streak.b;
            float windward=smoothstep(-.04,.103,dot(slope,vec2(.92,.392)));
            foam+=(1.-breaking)*(.26+.45*windward)*smoothstep(1.09-.52*storm,1.96-.44*storm,ridge);
            foam+=ring*.95+pool*.83;
            float coverage=smoothstep(.165,.88,foam+lace*.87)*smoothstep(0.,.4,foam);
            vec3 spume=mix(vec3(.862,.957,.96),vec3(.56,.657,.712),storm);
            spume*=mix(vec3(1.),vec3(.22,.31,.45),night);
            water=mix(water,spume*(.88+.19*spray+.06*crest),clamp(coverage*.67+foam*.36,0.,.97));
            if(impact.w>0.){
                vec3 fireDir=normalize(vec3(impact.x,31.,impact.y)-pos);
                float light=pow(max(0.,dot(fireDir,reflected)),9.)*exp(-.0042*length(p-impact.xy));
                water+=vec3(1.,.39,.065)*(light*2.6+pool*.52)*impact.w;
            }
            vec3 color=haze(water,dir,d);
            if(d>21000.)color=mix(color,atmosphere(dir),smoothstep(21000.,44000.,d));
            gl_FragColor=vec4(color,1.);
        }`
    })
    ocean=mesh(scene,grid,surface)
    ocean.frustumCulled=false
    ocean.renderOrder=2
    seaMirror.layers.set(1)
    for(const l of [sun,skyLight,fill])l.layers.enable(1)
}
function reflectCoast(){
    // Only solid terrain and fleet silhouettes participate in the reflection pass.
    const y=camera.position.y
    const level=y<72?0:y<230?1:y<630?2:3
    ocean.geometry.setIndex(waterIndices[Math.min(3,level+(quality<.7?1:0))])
    ocean.material.uniforms.fine.value=quality>=.7
    if(mode===mirrorMode&&(mode==='home'||mode==='hangar')&&seaMirror.aspect===camera.aspect)return
    mirrorMode=mode
    seaMirror.aspect=camera.aspect
    camera.updateMatrixWorld()
    seaMirror.position.copy(camera.position)
    seaMirror.position.y*=-1
    const forward=camera.getWorldDirection(V())
    forward.y*=-1
    seaMirror.up.set(0,1,0).applyQuaternion(camera.quaternion).negate()
    seaMirror.up.y*=-1
    seaMirror.lookAt(forward.add(seaMirror.position))
    seaMirror.projectionMatrix.copy(camera.projectionMatrix)
    seaMirror.updateMatrixWorld()
    reflectMatrix.multiplyMatrices(seaMirror.projectionMatrix,seaMirror.matrixWorldInverse)
    const width=quality<.7?320:640
    if(reflection.width!==width)reflection.setSize(width,width*9/16)
    for(const t of landTiles){
        if(t.visible){
            t.userData.original=t.geometry.index
            t.geometry.setIndex(t.userData.levels[quality<.7?4:3])
        }
    }
    renderer.shadowMap.autoUpdate=false
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(reflection)
    renderer.render(scene,seaMirror)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(1)
    renderer.shadowMap.autoUpdate=true
    for(const t of landTiles)if(t.visible)t.geometry.setIndex(t.userData.original)
}

// Anchor models to the triangles in the near mesh, including the shoreline.
const tileGrid=[],stands=new Map(),villages=[],clearings=[]
let habitat,treeShape,treeShader,basalt,stoneShader
let lastCell=''
const forestRange={value:3600}
// Rebuild a local ground-shadow map only when the aircraft crosses a forest patch.
const shadeMap=new T.DataTexture(new Uint8Array(1024*1024),1024,1024,T.RedFormat)
shadeMap.magFilter=shadeMap.minFilter=T.LinearFilter
const shadeCenter=new T.Vector2()
function shadeGround(x,z){
    shadeCenter.set(x,z)
    const data=shadeMap.image.data
    data.fill(0)
    function stamp(x,z,r,h){
        const u=Math.round((x-shadeCenter.x)/3+511.5),v=Math.round((z-shadeCenter.y)/3+511.5)
        if(u<42||v<42||u>=982||v>=982)return
        const w=Math.ceil(r/3),d=Math.ceil(h/3)
        for(let j=-w;j<=w+d;j++){
            const dz=(j-.5*d)/(w+.5*d)
            const k=(j+v)*1024+u-Math.round(j*.32)
            for(let i=-w;i<=w;i++){
                const t=1-dz*dz-i*i/(w*w)
                if(t>0)data[k+i]=Math.max(data[k+i],Math.min(255,410*t))
            }
        }
    }
    for(const {cx,cz,trees,stones} of stands.values()){
        if(Math.abs(cx-x)>1740||Math.abs(cz-z)>1740)continue
        if(trees){
            const a=trees.geometry.attributes.root.array
            for(let i=0;i<a.length;i+=4)stamp(a[i],a[i+2],a[i+3]*.32,a[i+3]*1.17)
        }
        if(stones){
            const m=stones.instanceMatrix.array
            for(let i=0;i<m.length;i+=16)stamp(m[i+12],m[i+14],m[i+5]*1.46,m[i+5]*.9)
        }
    }
    for(const p of clearings)if(p.shadow)stamp(p.x,p.z,p.r*.58,p.shadow)
    shadeMap.needsUpdate=true
}
function groundY(x,z){
    const u=(x+worldWidth/2)/4096,v=(z+worldWidth/2)/4096
    if(u<0||v<0||u>=14||v>=14)return -28
    const a=tileGrid[Math.floor(u)*14+Math.floor(v)]
    if(!a)return -28
    const i=u%1*tileSteps,j=v%1*tileSteps,dx=i%1,dz=j%1
    const stride=(tileSteps+1)*3,k=(Math.floor(j)*(tileSteps+1)+Math.floor(i))*3+1
    if(dx+dz<=1)return a[k]*(1-dx-dz)+a[k+3]*dx+a[k+stride]*dz
    return a[k+stride+3]*(dx+dz-1)+a[k+3]*(1-dz)+a[k+stride]*(1-dx)
}
function fieldIndex(x,z){
    const k=(mapSize-1)/worldWidth
    return 4*(Math.round((z+worldWidth/2)*k)*mapSize+Math.round((x+worldWidth/2)*k))
}
function randomSource(seed){
    return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
function createScenery(data){
    habitat=data
    assets.trees.premultiplyAlpha=true
    // Close trees have tapering trunks, crossed branch layers and two sloped crowns.
    // The first six indices alone draw the distant silhouette.
    const coords=[],uvs=[],indices=[]
    function vertex(x,y,z,u,v){
        uvs.push(u,v);coords.push(x,y,z)
        return uvs.length/2-1
    }
    for(let i=0;i<3;i++){
        const a=i*PI/3,x=.5*Math.cos(a),z=.5*Math.sin(a),j=coords.length/3
        vertex(-x,0,-z,0,.375);vertex(x,0,z,1,.375)
        vertex(x,1,z,1,1);vertex(-x,1,-z,0,1)
        indices.push(j,j+1,j+2,j,j+2,j+3)
    }
    for(const [h,r] of [[.97,.31],[.69,.48]]){
        const tip=vertex(0,h,0,.5,.1875),j=tip+1
        for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]])
            vertex(x*r,h-.28,z*r,.5+x*.5,.1875+z*.1875)
        for(let i=0;i<4;i++)indices.push(tip,j+i,j+(i+1)%4)
    }
    for(let i=0;i<=5;i++){
        const a=2*PI*i/5,j=coords.length/3
        for(const [r,h] of [[.033,-.06],[.013,.59]])vertex(r*Math.cos(a),h,r*Math.sin(a),i/5,-1)
        if(i)indices.push(j-2,j-1,j,j,j-1,j+1)
    }
    treeShape=new T.BufferGeometry()
    treeShape.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    treeShape.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    treeShape.setIndex(indices)
    treeShader=new T.ShaderMaterial({
        uniforms:{...skyUniforms,atlas:{value:assets.trees},radius:forestRange},
        side:T.DoubleSide,
        vertexShader:`
        attribute vec4 root,variation;
        varying vec2 st;
        varying vec3 shade;
        uniform float radius,storm,flash;
        void main(){
            vec3 aim=cameraPosition-root.xyz;
            float d=length(aim);
            vec2 side=normalize(vec2(aim.z,-aim.x)+.0001);
            float blend=smoothstep(420.,790.,d);
            float bearing=atan(side.y,side.x);
            float a=bearing+(1.-blend)*(mod(variation.z-bearing+3.14159,6.28318)-3.14159);
            vec2 right=vec2(cos(a),sin(a));
            vec2 away=vec2(-right.y,right.x);
            float height=root.w*(1.-smoothstep(radius*.77,radius,d));
            float width=height*variation.y;
            vec3 q=root.xyz;
            q.xz+=width*(position.x*right+position.z*away);
            q.y+=height*position.y;
            if(d>760.){
                float angle=clamp(aim.y/max(1.,d),0.,1.);
                q.xz-=away*height*position.y*angle*.52;
            }
            st=vec2((variation.x+uv.x)*.25,uv.y);
            float light=variation.w*(.59+.39*position.y+.075*position.x);
            float haze=1.-exp(-pow(d*(.000108+.000072*storm),1.24));
            shade=vec3(light*(1.-.24*storm)*(1.-haze),haze+.32*flash,d);
            gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
        }`,
        fragmentShader:`
        uniform sampler2D atlas;
        uniform float night;
        varying vec2 st;
        varying vec3 shade;
        void main(){
            vec3 tint=vec3(.215,.147,.088);
            if(st.y>0.){
                vec4 leaf=texture2D(atlas,st);
                if(leaf.a<mix(.41,.14,smoothstep(200.,1600.,shade.z)))discard;
                tint=leaf.rgb/max(leaf.a,.115);
                tint=mix(tint,vec3(dot(tint,vec3(.29,.59,.12))),.18)*vec3(.98,.95,.86);
            }
            gl_FragColor=vec4((tint*shade.x+vec3(.592,.714,.81)*shade.y)*mix(vec3(1.),vec3(.22,.30,.42),night),1.);
        }`
    })
    basalt=new T.IcosahedronGeometry(1,1)
    stoneShader=new T.ShaderMaterial({
        uniforms:{...skyUniforms,alpine:{value:assets.alpine},radius:forestRange},
        vertexShader:`
        varying vec3 world;
        uniform float radius;
        void main(){
            vec3 p=position;
            p*=.92+.17*sin(dot(p,vec3(16.6,7.2,5.3)));
            p.x+=.23*p.y+.18*p.z;
            p.y=min(.7+p.z*.15,p.y);
            float d=length(cameraPosition-instanceMatrix[3].xyz);
            p*=1.-smoothstep(1100.,min(radius,2240.),d);
            world=(instanceMatrix*vec4(p,1.)).xyz;
            gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
        fragmentShader:`
        varying vec3 world;
        uniform sampler2D alpine;
        uniform float storm,night;
        void main(){
            vec3 n=normalize(cross(dFdx(world),dFdy(world)));
            float light=.58+.75*max(0.,dot(n,vec3(.36,.49,-.77)));
            float grain=texture2D(alpine,(world.xz+world.y*vec2(.55,.87))/31.).r;
            grain+=texture2D(alpine,vec2(world.x+.65*world.z,world.y)/68.).r;
            vec3 col=vec3(.385,.368,.35)*light*(.12+.86*grain)*(1.-.31*storm);
            gl_FragColor=vec4(mix(col,vec3(.59,.7,.81),clamp(length(cameraPosition-world)*.000083,0.,.55))*mix(vec3(1.),vec3(.22,.30,.42),night),1.);
        }`})
    createSettlements()
}
function plantCell(ix,iz){
    const cx=ix*512,cz=iz*512
    const rand=randomSource(Math.imul(ix+1439,8191)^Math.imul(iz+373,524287))
    const roots=[],variations=[],rocks=[]
    const gaps=clearings.filter(p=>Math.abs(p.x-cx-256)<480&&Math.abs(p.z-cz-256)<480)
    let bottom=3000,top=0
    for(let i=0;i<32;i++)for(let j=0;j<32;j++){
        const x=cx+(i+rand())*16,z=cz+(j+rand())*16
        const y=groundY(x,z)
        if(y<-4||gaps.some(g=>(g.x-x)**2+(g.z-z)**2<g.r*g.r))continue
        const k=fieldIndex(x,z),density=habitat[k]/255,slope=habitat[k+2]/255
        if(y>9&&density>rand()*.96){
            const fir=rand()<clamp(.43+y*.00098-z*.000016,.25,.99)
            const h=(fir?18:12)+(fir?21:14)*rand()
            roots.push(x,y-1.6,z,h*(.77+density*.29))
            variations.push((fir?0:2)+(rand()>.54?1:0),(fir?.49:.79)+rand()*.21,rand()*PI*2,
                (.49+habitat[k+1]/305)*(.79+rand()*.38))
            bottom=Math.min(bottom,y);top=Math.max(top,y+h)
        }else if(rand()<(y<18?.27:slope>.54?.042:.007)){
            const s=y<18?2+rand()*7:3+rand()**2*22
            rocks.push([x,y,z,s])
        }
    }
    let trees,stones
    if(roots.length){
        const g=new T.InstancedBufferGeometry()
        g.setAttribute('position',treeShape.attributes.position.clone())
        g.setAttribute('uv',treeShape.attributes.uv.clone())
        g.setIndex(treeShape.index.clone())
        g.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),4))
        g.setAttribute('variation',new T.InstancedBufferAttribute(new Float32Array(variations),4))
        g.instanceCount=roots.length/4
        g.boundingSphere=new T.Sphere(V(cx+256,(bottom+top)*.5,cz+256),Math.hypot(390,(top-bottom)*.5))
        trees=mesh(scene,g,treeShader)
        trees.name='Mountain forest'
    }
    if(rocks.length){
        stones=new T.InstancedMesh(basalt,stoneShader,rocks.length)
        const mat=new T.Matrix4()
        for(const [i,[x,y,z,s]] of rocks.entries()){
            mat.makeRotationY(rand()*PI).scale(V(s*(1+rand()),s*(.5+rand()*.85),s)).setPosition(x,y-.18*s,z)
            stones.setMatrixAt(i,mat)
        }
        stones.name='Outcrops'
        stones.layers.enable(1)
        scene.add(stones)
    }
    return {trees,stones,cx:cx+256,cz:cz+256}
}
function updateScenery(){
    const p=camera.position
    for(const obj of villages)obj.visible=obj.position.distanceToSquared(p)<6600**2
    const radius=forestRange.value=quality<.65?1850:3600
    const a=Math.floor(p.x/512),b=Math.floor(p.z/512)
    const key=a+' '+b+' '+radius
    if(lastCell!==key){
        lastCell=key
        const span=Math.ceil(radius/512)
        for(const [k,cell] of stands){
            if(Math.abs(cell.cx/512-a-.5)<=span&&Math.abs(cell.cz/512-b-.5)<=span)continue
            if(cell.trees){
                cell.trees.removeFromParent()
                cell.trees.geometry.dispose()
            }
            if(cell.stones){cell.stones.removeFromParent();cell.stones.dispose()}
            stands.delete(k)
        }
        for(let i=a-span;i<=a+span;i++)for(let j=b-span;j<=b+span;j++){
            const k=256*i+j
            if(!stands.has(k))stands.set(k,plantCell(i,j))
        }
        shadeGround(a*512+256,b*512+256)
    }
    for(const {cx,cz,trees,stones} of stands.values()){
        const d=Math.hypot(cx-p.x,cz-p.z)
        if(trees){
            trees.visible=d<radius+370
            const close=d<(quality<.65?615:960)&&p.y<trees.geometry.boundingSphere.center.y+890
            trees.geometry.setDrawRange(0,close?Infinity:6)
            if(close&&p.y<165&&quality>=.65)trees.layers.enable(1)
            else trees.layers.disable(1)
        }
        if(stones)stones.visible=d<Math.min(radius,2240)+370
    }
}

// Hand-picked coves on the height map. Local +Z points out to sea.
function createSettlements(){
    clearings.push({x:-1828,z:-334,r:105,shadow:58})
    const white=steel(0xbebaaa,.06,.84),red=steel(0x913a27,.18,.74),slate=steel(0x384046)
    const cedar=steel(0x71543f,.04,.89),glass=steel(0x24333c,.55,.19)
    const ports=[[-1696,3840,2],[-1760,896,1],[1472,864,3],[-416,-2336,1],[-4288,-5568,2],
        [1120,-2944,3],[3040,5280,3],[-10432,-10656,2],[5824,-14560,3],[13952,11776,2],
        [-6880,17952,0],[-16800,-64,0],[-12160,10304,0],[12160,2944,0],[21088,-2144,3],
        [3776,15296,0],[-16640,-13312,0],[-15584,20064,2]]
    const peaks=[[-2880,4576],[3008,1632],[-3072,-3552],[4928,-4160],[-5376,-8352],
        [4160,-12448],[15040,-12320],[-5184,14208],[-11616,8128],[-13728,-14528],[10176,-608],[21600,7232]]
    for(const [x,z,turn] of [...ports,...peaks]){
        const summit=turn===undefined
        const obj=new T.Group(),rand=randomSource(x*317+z)
        obj.name=summit?'Ridge transmitter':'Fishing village'
        obj.position.set(x,groundY(x,z),z)
        obj.rotation.y=(turn||0)*PI/2
        const s=Math.sin(obj.rotation.y),c=Math.cos(obj.rotation.y)
        const at=(u,v)=>[x+u*c+v*s,z-u*s+v*c]
        const elevation=(u,v)=>groundY(...at(u,v))-obj.position.y
        const gap=(u,v,r,shadow)=>{
            const [x,z]=at(u,v)
            clearings.push({x,z,r,shadow})
        }
        const box=(u,h,v,w,b,d,m)=>mesh(obj,new T.BoxGeometry(w,b,d),m,u,h,v)
        let lamp
        if(summit){
            gap(0,0,17,18)
            const beam=(a,b,r,m)=>{
                const p=mesh(obj,new T.CylinderGeometry(r,r,a.distanceTo(b),5),m)
                p.position.lerpVectors(a,b,.5)
                p.quaternion.setFromUnitVectors(V(0,1,0),b.sub(a).normalize())
            }
            const leg=(i,k)=>V(Math.sin(i*PI/2)*(9-.93*k),k*10-4,Math.cos(i*PI/2)*(9-.93*k))
            for(let k=0;k<8;k++)for(let i=0;i<4;i++){
                const color=k%4<2?white:red
                beam(leg(i,k),leg(i,k+1),.58,color)
                beam(leg(i,k),leg(i+1,k+1),.29,color)
                beam(leg(i,k),leg(i+1,k),.31,slate)
            }
            box(0,76,0,7,1,7,slate)
            box(0,82,0,1,13,1,red)
            for(const i of [-1,1])box(i*3,72,0,.84,6,2,white)
            lamp=glow(0xff2812,15)
            lamp.position.set(0,89,0)
        }else{
            const sea=-obj.position.y
            box(0,sea+2,38,7,1.3,76,cedar)
            box(0,sea+2,76,32,1.3,7,cedar)
            for(const side of [-1,1])for(let v=12;v<80;v+=8)
                box(side*3.4,sea-2.7,v,.83,13,.83,slate)
            gap(0,6,25)
            if(rand()>.5||x===-1760||x===1472){
                const u=25,v=-28,h=elevation(u,v)
                gap(u,v,28,56)
                const tower=(r1,r2,y,b,m)=>mesh(obj,new T.CylinderGeometry(r1,r2,b,16),m,u,h+y,v)
                tower(6.8,8,1,15,white)
                tower(5.8,6.8,14.5,12,red)
                tower(4.8,5.8,26.5,12,white)
                tower(7,5,33,2,slate)
                tower(4,4,37,6,glass)
                tower(.25,6,42,4,red)
                box(u,h+2,v+7.5,2.6,4,.6,slate)
                for(const [y,r] of [[7,6.9],[16,6.2],[25,5.5]])box(u,h+y,v+r,1.25,2.2,.5,glass)
                mesh(obj,new T.TorusGeometry(6.65,.21,4,16),slate,u,h+35.7,v).rotation.x=PI/2
                for(let i=0;i<8;i++)box(u+4*Math.cos(i*PI/4),h+37,v+4*Math.sin(i*PI/4),.45,6,.45,white)
                lamp=glow(0xffd293,32)
                lamp.position.set(u,h+37,v+4.4)
            }
        }
        // Seat the foundations below the lowest corner and keep the eaves above the hillside.
        for(let i=0;i<(summit?1:24);i++){
            const u=summit?30:(i%8-3.5)*35+rand()*9,v=summit?0:-33-Math.floor(i/8)*37-rand()*12
            const [a,b]=at(u,v)
            if(clearings.some(g=>Math.hypot(g.x-a,g.z-b)<g.r+9))continue
            const corners=[elevation(u-9,v-7),elevation(u-9,v+7),elevation(u+9,v-7),elevation(u+9,v+7)]
            const low=Math.min(...corners),high=Math.max(...corners)
            if(low+obj.position.y<4||high-low>7||(!summit&&rand()<.22))continue
            gap(u,v,21,18)
            const h=high+5+rand()*4,w=13+rand()*8,d=9+rand()*5
            const roof=rand()>.46?red:slate
            box(u,(low+h)/2-1,v,w,h-low+2,d,rand()>.4?white:cedar)
            box(u,(low+high)/2-.6,v,w+.6,high-low+2.7,d+.6,slate)
            box(u,h-.24,v,w+1,.55,d+1,slate)
            box(u+2,high+2.1,v+d*.5,2.1,4,.45,cedar)
            const g=new T.CylinderGeometry(1,1,d+2,3).rotateX(-PI/2).scale((w+2)/Math.sqrt(3),3.4,1)
            mesh(obj,g,roof,u,h+1.6,v)
            box(u-w*.3,h+3,v+2,1.45,6,1.6,slate)
            for(const side of [-1,1]){
                for(let j=-1;j<=1;j++)box(u+j*w*.3,h-2.5,v+side*d*.5,2.4,1.9,.28,glass)
                box(u+side*w*.5,h-2.5,v,.28,2.2,3.4,glass)
            }
        }
        batch(obj)
        for(const m of obj.children){m.castShadow=false;m.receiveShadow=false;m.layers.enable(1)}
        if(lamp)obj.add(lamp)
        villages.push(obj)
        scene.add(obj)
    }
}

let ac,master,canopy,outside,airflow,wave,radioSource,lastStrike=0,audioOn=true
const samples={},weaponBuffers={},loops={},playing=new Set(),decoding={}
let previewing=null
const soundData=Object.entries({...soundFiles,...arsenalFiles}).map(([name,url])=>[name,(async()=>{
    try{
        const res=await fetch(url)
        if(!res.ok)throw Error(res.status)
        return await res.arrayBuffer()
    }catch(error){console.warn('Sound unavailable',name,error)}
})()])
function radioStop(){
    if(radioSource){radioSource.pause();radioSource.bus?.disconnect()}
    radioSource=null
}
function radio(cue){
    if(!audioOn||!volumes.voice||!radioClips[cue]||!ac)return
    radioStop()
    tone(2250,890,.166,.21,true,0,'voice')
    const voice=radioSource=new Audio(radioClips[cue])
    // Preserve the radio's v10 level on devices with fixed media volume.
    if(ac.createMediaElementSource&&location.protocol!=='file:'){
        voice.bus=ac.createMediaElementSource(voice)
        const trim=ac.createGain()
        trim.gain.value=.63/.44
        voice.bus.connect(trim).connect(buses.voice)
    }else voice.volume=.63*volumes.main*volumes.voice
    voice.onended=()=>{if(radioSource===voice){tone(1420,2450,.2,.19,true,0,'voice');radioStop()}}
    voice.onerror=()=>{if(radioSource===voice)radioStop()}
    voice.play().catch(voice.onerror)
}
function soundInit(){
    if(!window.AudioContext)return
    if(ac){if(ac.state==='suspended')ac.resume();return}
    ac=new AudioContext()
    master=ac.createGain()
    master.gain.value=audioOn?.44*volumes.main:0
    const limiter=ac.createDynamicsCompressor()
    limiter.threshold.value=-7
    limiter.knee.value=6
    limiter.ratio.value=9
    limiter.attack.value=.003
    limiter.release.value=.15
    master.connect(limiter).connect(ac.destination)
    outside=ac.createGain()
    canopy=ac.createBiquadFilter()
    canopy.Q.value=-3
    canopy.frequency.value=18000
    canopy.connect(outside).connect(master)
    for(const id of ['engine','effects','air','alerts','voice']){
        const bus=buses[id]=ac.createGain()
        bus.gain.value=volumes[id]
        bus.connect(id==='alerts'||id==='voice'?master:canopy)
    }
    for(const [name,pending] of soundData)decoding[name]=pending.then(async bytes=>{
        if(!bytes)return
        try{
            const bank=name in arsenalFiles?weaponBuffers:samples
            const buffer=bank[name]=await ac.decodeAudioData(bytes)
            if(!['idle','roar','burn','rain'].includes(name))return
            const source=ac.createBufferSource(),level=ac.createGain()
            source.loop=true
            source.buffer=buffer
            level.gain.value=0
            source.connect(level).connect(name==='rain'?buses.air:buses.engine)
            source.start()
            loops[name]={level:level.gain,rate:source.playbackRate}
        }catch(error){console.warn('Sound decode failed',name,error)}
    })
    wave=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate)
    const data=wave.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const hiss=ac.createBufferSource(),wind=ac.createBiquadFilter()
    hiss.buffer=wave
    hiss.loop=true
    airflow=ac.createGain()
    airflow.gain.value=0
    wind.type='bandpass'
    wind.frequency.value=780
    wind.Q.value=.44
    hiss.connect(wind).connect(airflow).connect(buses.air)
    hiss.start()
}
function loopMix(name,volume,rate){
    const loop=loops[name]
    if(!loop)return
    loop.level.setTargetAtTime(volume,ac.currentTime,volume?.19:.055)
    loop.rate.setTargetAtTime(rate,ac.currentTime,.34)
}
function mixEngine(){
    if(!ac)return
    const now=ac.currentTime,air=mode==='air',running=air&&flight.hp>0
    const speed=running?clamp(flight.speed/activeJet.speed):0
    const thrust=running&&flight.boost?1:speed*.83
    const pitch=clamp(19/activeJet.length,.89,1.13)
    const deck=mode==='home'||mode==='hangar'
    const inside=air&&view===1
    // Keep the radio, seeker and warning tones on the pilot's side of the canopy.
    canopy.frequency.setTargetAtTime(inside?1650:18000,now,.07)
    const speaking=radioSource&&volumes.voice>0
    outside.gain.setTargetAtTime((speaking?.52:1)*(inside?.76:1),now,speaking?.045:.22)
    const engine=.35*(running?.15+.85*remainingPower(flight):1)
    loopMix('idle',engine*(running?.36-.21*thrust:deck?.112:0),pitch*(.76+thrust*.39))
    loopMix('roar',engine*(running?.16+.4*thrust:deck?.093:0),pitch*(.72+thrust*.46))
    loopMix('burn',running&&flight.boost?engine*.56:0,.91+.16*speed)
    loopMix('rain',air?weather.rain*(inside?.66:.4):0,.92+.19*speed)
    airflow.gain.setTargetAtTime(running?speed*(.024+.035*Math.abs(flight.bank))+(loops.roar?0:.035):0,now,.13)
    if(weather.strike!==lastStrike){
        lastStrike=weather.strike
        if(air)sfx('thunder',1.05,.89+Math.random()*.18,skyUniforms.boltDir.value.dot(side),.55+Math.random()*.8)
    }
}
function sfx(name,volume,rate=1,pan=0,delay=0,cutoff=0){
    const buffer=weaponBuffers[name]||samples[name]
    const sample=mode==='hangar'&&previewing
    if(!ac||!audioOn||!buffer||(!sample&&mode!=='air')||playing.size>=36)return
    const src=ac.createBufferSource(),level=ac.createGain()
    src.buffer=buffer
    src.playbackRate.value=rate
    level.gain.value=volume
    let out=src.connect(level)
    if(cutoff){
        const filter=ac.createBiquadFilter()
        filter.frequency.value=cutoff
        filter.Q.value=-3
        out=out.connect(filter)
    }
    if(pan&&ac.createStereoPanner){
        const stereo=ac.createStereoPanner()
        stereo.pan.value=clamp(pan,-.92,.92)
        out=out.connect(stereo)
    }
    out.connect(name==='thunder'||name==='splash'?buses.air:name==='pass'||name==='launch'?buses.engine:buses.effects)
    playing.add(src)
    if(sample)sample.sources.add(src)
    src.onended=()=>{
        playing.delete(src)
        if(sample&&sample.sources.delete(src)&&!sample.sources.size&&previewing===sample)stopAudition()
    }
    src.start(ac.currentTime+delay)
}
function stopEffects(){
    stopAudition()
    for(const src of playing)src.stop()
    playing.clear()
}
function refreshSpeakers(){
    const muted=!audioOn||!volumes.main||!volumes.effects
    if(muted)stopAudition()
    for(const [id,label] of [['testWeapon',activeJet.weapon],['testGun',activeJet.gun]]){
        const button=$(id)
        button.disabled=muted
        button.title=muted?'Enable sound and weapon volume to preview':'Hear '+label
        button.setAttribute('aria-label',button.title)
        button.querySelector('use').setAttribute('href',muted?'#muted':'#speaker')
    }
}
function stopAudition(){
    const a=previewing
    if(!a)return
    previewing=null
    a.button.classList.remove('playing')
    for(const src of a.sources){src.stop();playing.delete(src)}
    a.sources.clear()
}
async function audition(gun){
    const button=$(gun?'testGun':'testWeapon')
    if(button.disabled||mode!=='hangar')return
    stopAudition()
    soundInit()
    if(!ac)return
    const a=previewing={button,sources:new Set()}
    button.classList.add('playing')
    const name=activeJet.weapon.toLowerCase()
    const file=variants[activeJet.name]?name+(gun?'gun':''):gun?activeJet.damage>=27?'heavy':'cannon':'rocket'
    await decoding[file]
    if(previewing!==a)return
    if(gun)for(let i=0;i<4;i++)gunSound(i*activeJet.rate)
    else{
        launchSound(.32,activeJet.weapon==='Fork')
        if(activeJet.weapon==='Fork')launchSound(-.32,true)
        const detail={bloom:'bloomopen',tide:'tidedive',lynx:'lynxburst'}[name]
        if(detail&&decoding[detail]){
            await decoding[detail]
            if(previewing!==a)return
            sfx(detail,.45,1,-.17,name==='bloom'?.55:.95)
        }
    }
    if(!a.sources.size)stopAudition()
}
function gunSound(delay=0){
    const twin=activeJet.muzzles.length===2,heavy=activeJet.damage>=27
    const custom=activeJet.weapon.toLowerCase()+'gun'
    const file=weaponBuffers[custom]?custom:heavy?'heavy':'cannon'
    const rate=(file===custom?.977:heavy?.91:twin?1.14:1)+Math.random()*(file===custom?.046:.09)
    const gain=file===custom?(twin?.31:heavy?.56:.44):twin?.57:heavy?1.02:.81
    sfx(file,gain,rate,twin?-.34:.09,delay)
    if(twin)sfx(file,gain,rate*.96,.34,delay+.013)
}
function launchSound(pan,paired=false){
    const name=activeJet.weapon.toLowerCase()
    if(weaponBuffers[name]){
        sfx(name,({bolt:.91,quake:.77,bloom:.55,tide:.56,pulse:1.03,lynx:.61})[name],1,pan)
    }else if(name==='swarm'){
        for(let i=0;i<5;i++)sfx('rocket',.45,1.32+Math.random()*.25,(i-2)*.29,i*.065)
    }else if(activeJet.velocity)sfx('rocket',paired?.71:1.12,clamp(activeJet.velocity/680,.78,1.27),pan)
    else sfx('impact',1.12,name==='pulse'?1.35:.96,pan)
}
function worldSound(name,p,size,rate){
    const delta=p.clone().sub(camera.position),d=delta.length()
    if(d>5500)return
    const pan=delta.dot(V(1,0,0).applyQuaternion(camera.quaternion))/Math.max(20,d)
    // Compress travel time over the game's kilometer-scale combat ranges.
    sfx(name,size/(1+d/950),rate,pan,Math.min(.68,d/2350),15500/(1+d/340))
}
function tone(from,to,duration,volume,noise=false,delay=0,channel='alerts'){
    if(!ac||!audioOn)return
    const t=ac.currentTime+delay
    const osc=noise?ac.createBufferSource():ac.createOscillator()
    const gain=ac.createGain()
    let pitch
    if(noise){
        const filter=ac.createBiquadFilter()
        filter.type='lowpass'
        filter.Q.value=1.6
        pitch=filter.frequency
        osc.buffer=wave
        osc.loop=true
        osc.connect(filter).connect(gain)
    }else{
        pitch=osc.frequency
        osc.connect(gain)
    }
    pitch.setValueAtTime(from,t)
    pitch.exponentialRampToValueAtTime(to,t+duration)
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.exponentialRampToValueAtTime(volume,t+.012)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    gain.connect(buses[channel])
    osc.start(t)
    osc.stop(t+duration+.02)
}
function chime(){
    soundInit()
    tone(860,600,.115,.148)
}

// Ship axes match the airframe: bow at -Z, waterline at Y=0. Deck artwork uses metres.
function carrierPaint(parking){
    const tex=canvasTex(1024,c=>{
        c.canvas.height=4096
        c.scale(1024/84,4096/336)
        c.translate(42,168)
        let seed=713
        const rand=()=>((seed=seed*16807%2147483647)/2147483647)
        const white='#e3e3d5',yellow='#ffb32d',black='#272d32'
        function strip(x,z,w,h,col){c.fillStyle=col;c.fillRect(x-w/2,z-h/2,w,h)}
        function stroke(points,width,col,dash=[]){
            c.beginPath()
            for(const [x,z] of points)c.lineTo(x,z)
            c.setLineDash(dash)
            c.strokeStyle=col
            c.lineWidth=width
            c.stroke()
        }
        function stencil(x,z,value,size,col){
            c.fillStyle=col
            c.font='bold '+size+'px Bahnschrift, Arial'
            c.textBaseline='middle'
            c.textAlign='center'
            c.fillText(value,x,z)
        }
        strip(0,0,84,336,'#606970')
        strip(0,0,29,336,'#4f575f')
        strip(0,0,1.3,336,'#161c24')
        for(let j=-168;j<168;j+=8)for(let i=-42;i<42;i+=4){
            strip(i+2,j+4,3.96,7.96,rand()>.5?'#0a14210b':'#f9f4d906')
            strip(i,j+4,.052,8,'#02061160')
            strip(i+2,j,4,.069,'#0e192766')
        }
        for(let i=0;i<11200;i++){
            strip(rand()*84-42,rand()*336-168,rand()*.15,rand()*6,rand()>.46?'#000a1713':'#ffeddd0b')
        }
        for(const s of [-1,1]){
            // Edge lanes, aircraft elevators, safety hatching and turnouts.
            strip(s*14,0,.8,331,black)
            strip(s*14,0,.54,331,white)
            strip(s*14.61,0,.18,331,yellow)
            stroke([[s*16.3,160],[s*16.3,100],[s*18.5,92],[s*18.5,-105],[s*16,-130],[s*16,-163]],.28,yellow,[2,1])
            stroke([[s*19,-158],[s*19,-125],[s*32,-73],[s*32,116],[s*20,149]],.18,white)
            for(let z=-144;z<150;z+=4)stroke([[s*14.8,z],[s*16.2,z-2]],.42,'#eeeecccd')
            for(let z=-125;z<151;z+=25){
                strip(s*11.91,z,3.62,.45,white)
                if(z%50===0)strip(s*11.91,z+1,3.62,.45,white)
            }
            for(const z of [-96,-38,71,118]){
                const x=s*30.6
                strip(x,z,21.7,19,black)
                strip(x,z,21.3,18.6,yellow)
                strip(x,z,21,18.3,'#535e68')
                for(let k=-8;k<=8;k++)strip(x+k,z,.07,18,'#16212d8a')
                for(const a of [-1,1])for(let j=-9;j<10;j++){
                    stroke([[x+j,z+a*9],[x+j+.65,z+a*8.15]],.55,black)
                }
            }
            for(let z=-158;z<160;z+=5){
                strip(s*1.3,z,.27,3,yellow)
                strip(s*.43,z,.21,5,'#a8afb4')
                if(z>=-135&&z<73&&z%20===2)
                    stroke([[s*6,z+2],[s*2.8,z]],.62,'#f8f3e7d0')
            }
            for(let z=-168;z<168;z+=2.5)for(let x=2;x<42;x+=2.5){
                strip(x*s,z,.199,.2,'#9ca6aa')
                strip(x*s,z,.145,.148,'#0a1422')
            }
            for(const z of [133,-139]){
                for(let i=0;i<8;i++)strip(s*(2.5+1.41*i),z,.85,8,white)
                strip(s*7.45,z+5.1,12,.51,white)
            }
            for(const z of [100,65,-60,-121]){
                for(let i=0;i<3;i++)strip(s*(6.3+i*1.23),z,.8,4.6,white)
            }
            for(let i=0;i<330;i++){
                const x=s*(1.5+rand()*5),z=rand()*286-143
                stroke([[x,z],[x+rand()*.26,z+rand()*25]],rand()*.35+.04,'#090c132c')
            }
        }
        strip(0,0,.17,336,'#969a98')
        for(const z of [106,99,92,85]){
            strip(0,z,28,.49,'#1c2127')
            strip(0,z+.25,28,.09,'#8e979e')
        }
        stencil(0,151,'07',11,white)
        stencil(0,-152,'07',11,white)
        stencil(-23,-16,'RESOLUTE',2.37,white)
        stencil(-23,-13,'C N S    0 7',1.14,yellow)
        for(const s of [-1,1]){
            stencil(s*9,111,'07',3.4,white)
            stencil(s*9,115,s<0?'PORT':'STBD',1.17,white)
            stencil(s*22,139,'KEEP CLEAR',1.05,yellow)
        }
        // Contact shadows stay attached to the parked airframes and island.
        for(const [x,z,a] of parking){
            c.save()
            c.translate(x-.65,z+1.9)
            c.rotate(-a)
            c.fillStyle='#0d1218a4'
            c.beginPath()
            for(const [xx,zz] of [[0,-10.8],[2,-3],[7,2],[7,4],[3,4],[4,7.5],[-4,7.5],[-3,4],[-7,4],[-7,2],[-2,-3]])c.lineTo(xx,zz)
            c.fill()
            c.restore()
        }
        c.fillStyle='#07131e60'
        c.beginPath()
        for(const [x,z] of [[20,-4],[35,-4],[34,37],[21,73],[13,73],[16,55],[6,55],[7,45],[12,39]])c.lineTo(x,z)
        c.fill()
        for(const s of [-1,1]){
            for(const z of s>0?[44,121]:[-1,66,125])strip(18.92*s,z+1.35,2.96,5.75,'#0a1320b0')
        }
        const px=c.getImageData(0,0,1024,4096)
        for(let k=0;k<px.data.length;k+=4){
            const delta=rand()*26-13
            for(let j=k;j<k+3;j++)px.data[j]+=delta
        }
        c.putImageData(px,0,0)
    })
    tex.anisotropy=8
    tex.colorSpace=T.SRGBColorSpace
    return tex
}

function paintedMetal(){
    const texture=canvasTex(512,(c,n)=>{
        c.fillStyle='#eee';c.fillRect(0,0,n,n)
        for(let j=0;j<n;j+=64)for(let i=0;i<n;i+=128){
            c.fillStyle='rgba(39,54,69,'+(Math.random()*.09)+')'
            c.fillRect(i,j,128,64)
            c.fillStyle='#2d354738'
            c.fillRect(i,j,128,1);c.fillRect(i,j,1,64)
            c.fillStyle='#ffffedaa'
            c.fillRect(i,j+1,127,1)
            for(let a=3;a<128;a+=8)c.fillRect(i+a,j+3,1.6,1.6)
        }
        for(let i=0;i<4100;i++){
            c.fillStyle=i%4?'#6445370e':'#fff3de1b'
            c.fillRect(Math.random()*n,Math.random()*n,Math.random()*3,Math.random()*30)
        }
    })
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.colorSpace=T.SRGBColorSpace
    return texture
}
let fleetPaint

// Hull, bridge, radars and railings share one vertex-coloured static mesh.
function shipModel(carrier,hostile=false){
    const ship=new T.Group()
    const lod=new T.LOD(),detail=new T.Group()
    ship.add(lod)
    lod.addLevel(detail,0)
    ship.name=carrier?'CNS Resolute':hostile?'Strike frigate':'Escort destroyer'
    const pos=[],normals=[],colors=[],indices=[],silhouette=[],beacons=[],tints=[]
    const hull=hostile?0x444956:0x808b95,light=hostile?0x717581:0xa8b3bb
    const deck=hostile?0x34373f:0x4d5861,edge=0x343d47,dark=0x192531,glass=0x163647
    const accent=hostile?0xe64832:0xf7ac38,ivory=0xd6dccf
    const c=new T.Color(),n=V(),q=V(),m=new T.Matrix4(),upAxis=V(0,1,0)
    const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,9),sphere=new T.SphereGeometry(1,12,8)
    function append(g,color){
        const p=g.attributes.position,b=g.attributes.normal,k=pos.length/3
        c.setHex(color)
        for(let i=0;i<p.count;i++){
            q.fromBufferAttribute(p,i).applyMatrix4(m)
            n.fromBufferAttribute(b,i).transformDirection(m)
            pos.push(q.x,q.y,q.z)
            normals.push(n.x,n.y,n.z)
            colors.push(c.r,c.g,c.b)
        }
        for(const i of g.index.array)indices.push(i+k)
    }
    function box(x,y,z,w,h,l,col,angle=0){
        m.makeRotationY(angle).scale(V(w,h,l)).setPosition(x,y,z)
        append(cube,col)
    }
    function rod(x,y,z,a,b,d,r,col,round=false){
        const axis=V(a-x,b-y,d-z)
        const len=axis.length()
        m.makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(upAxis,axis.normalize()))
            .scale(V(r,len,r)).setPosition((x+a)*.5,(y+b)*.5,(z+d)*.5)
        append(round?tube:cube,col)
    }
    function post(x,y,z,r,h,col){
        m.makeScale(r,h,r).setPosition(x,y+h/2,z)
        append(tube,col)
    }
    function radar(x,y,z,r){
        post(x,y,z,r*.7,r*.73,deck)
        post(x,y+.65*r,z,r,r*.76,light)
        m.makeScale(r,r,r).setPosition(x,y+r*1.41,z)
        append(sphere,ivory)
    }
    function lamp(x,y,z,col){
        beacons.push(x,y,z)
        c.setHex(col)
        tints.push(c.r,c.g,c.b)
    }
    function face(a,b,d,e,col){
        const i=pos.length/3
        n.subVectors(b,a).cross(q.subVectors(d,a)).normalize()
        c.setHex(col)
        for(const v of [a,b,d,e]){
            pos.push(v.x,v.y,v.z)
            normals.push(n.x,n.y,n.z)
            colors.push(c.r,c.g,c.b)
        }
        indices.push(i,i+1,i+2,i,i+2,i+3)
        silhouette.push(i,i+1,i+2,i,i+2,i+3)
    }
    function tower(x,y,z,w,h,l,shrink,col){
        const p=(u,v,r)=>V(x+u*(w*.5-v*shrink),y+h*v,z+r*(l*.5-v*shrink))
        for(const s of [-1,1]){
            face(p(s,0,-s),p(s,1,-s),p(s,1,s),p(s,0,s),col)
            face(p(s,0,s),p(s,1,s),p(-s,1,s),p(-s,0,s),col)
        }
        face(p(-1,1,-1),p(-1,1,1),p(1,1,1),p(1,1,-1),deck)
    }
    // Longitudinal stations store keel beam plus the asymmetric port and starboard deck.
    const shape=carrier?[
        [-163,.5,19,19],[-151,5,21,22],[-116,12,24,25],[-89,16,36,34],
        [-61,19,36,34],[-48,20,41,34],[-12,20,41,37],[19,20,39,37],
        [52,20,34,37],[84,20,34,34],[108,19,34,34],[129,18,31,32],[150,16,23,24],[157,15,21,21]
    ]:[
        [-76,.16,.2,.2],[-70,2,3,3],[-51,5.8,7.1,7.1],[-24,8,10,10],[35,8,10,10],[67,7.2,8.9,8.9],[74,7,8,8]
    ]
    const top=carrier?20:7.2
    const border=[]
    for(const s of [1,-1]){
        for(const [z,beam,left,right] of s===1?shape:[...shape].reverse()){
            const x=s*(s===1?right:left)
            border.push([V(.9*s*beam,-4,z*.96),V(s*beam,.54,z*.96),V(s*beam,top*.136,z*.967),V(s*beam,top*.58,z*.99),
                V(x,top-1.8,z),V(x,top-.51,z),V(x,top,z)])
        }
    }
    for(let j=0;j<border.length;j++){
        const p=border[j],next=border[(j+1)%border.length]
        for(let i=0;i<6;i++)face(p[i],p[i+1],next[i+1],next[i],[0x402b2b,0x252f38,hull,deck,edge,light][i])
        if(!carrier)face(p[6],V(0,top,p[6].z),V(0,top,next[6].z),next[6],deck)
        if(carrier){
            const a=p[6],b=next[6]
            rod(a.x,top-.9,a.z,b.x,top-.9,b.z,.23,ivory)
            rod(a.x,top-.42,a.z,b.x,top-.42,b.z,.25,deck)
        }
    }
    function bridge(x,y,z,w,l,h){
        box(x,y,z,w+.45,.31,l+.48,edge)
        box(x,y+h*.5,z,w,h,l,glass)
        box(x,y+h+.1,z,w+.61,.44,l+.66,light)
        for(const s of [-1,1]){
            for(let i=-w/2;i<w/2+.1;i+=1.59)box(x+i,y+h*.5,z+s*l*.5,.125,h,.19,light)
            for(let i=-l/2;i<l/2+.1;i+=1.62)box(x+s*w*.5,y+h*.5,z+i,.19,h,.121,light)
        }
    }
    function mast(x,y,z,h){
        const w=h*.165
        post(x,y,z,.235,h*1.31,edge)
        for(const s of [-1,1]){
            rod(x+w*s,y,z,x,y+h,z,.32,light)
            rod(x,y,z+w*s,x,y+h,z,.32,hull)
            rod(x,y+h*.75,z,x+3.5*s,y+h,z,.173,hull)
            post(x+3.5*s,y+h,z,.085,1.72,dark)
        }
        for(let i=1;i<=4;i++)box(x,y+h*i/4,z,7.35,.211,1.2,edge)
        box(x,y+h*.53,z-.82,w*3.31,h*.21,1.51,dark,-.3)
        box(x,y+h*1.12,z,3.74,.42,.63,light,.51)
        lamp(x,y+h*1.31,z,0xff2309)
    }
    const gunParts=[]
    function gun(x,y,z,heading){
        const start=indices.length,lodStart=silhouette.length
        post(x,y,z,1.83,1.18,deck)
        tower(x,y+1.06,z,3.82,2.07,4.19,.67,light)
        for(const s of [-.27,.27])rod(x+s,y+2.15,z,x+s,y+2.85,z+heading*6,.23,dark,true)
        if(hostile){
            gunParts.push({x,y,z,faces:indices.splice(start)})
            silhouette.length=lodStart
        }
    }
    if(carrier){
        const parking=[[-27,111,.45],[-26,82,.42],[-27,53,.53],[-29,23,.82],[-29,-39,.48],[-26,-69,.47],[26,-63,-.49],[26,68,-.48],[26,98,-.42]]
        const tex=carrierPaint(parking)
        const g=new T.ShapeGeometry(new T.Shape(border.map(row=>new T.Vector2(row[6].x,-row[6].z))))
        const points=g.attributes.position
        for(let i=0;i<points.count;i++)g.attributes.uv.setXY(i,points.getX(i)/84+.5,points.getY(i)/336+.5)
        const runway=mesh(ship,g.rotateX(-PI/2),steel(0xffffff,.23,.81,{map:tex}),0,20,0)
        runway.name='Flight deck'
        runway.receiveShadow=true
        // One draw per material across the entire parked squadron.
        const transforms=parking.map(([x,z,a])=>new T.Matrix4().makeRotationY(a).setPosition(x,22.05,z))
        for(const part of bandit.children){
            if(!part.isMesh)continue
            const row=new T.InstancedMesh(part.geometry,part.material,parking.length)
            transforms.forEach((matrix,i)=>row.setMatrixAt(i,matrix))
            detail.add(row)
        }
        for(const mat of transforms)for(const [x,z] of [[-1.82,1.8],[1.82,1.8],[0,-5.13]]){
            const v=V(x,0,z).applyMatrix4(mat)
            post(v.x,20.35,v.z,.112,1.49,light)
            rod(v.x-.18,20.37,v.z,v.x+.18,20.37,v.z,.37,dark,true)
        }
        for(const z of [85,92,99,106]){
            rod(-14,20.102,z,14,20.102,z,.046,edge,true)
            for(const s of [-1,1])box(14.74*s,20.15,z,1.28,.3,.69,accent)
        }
        // Island with two projecting flight-control galleries and signal mast.
        tower(27.4,20,-.5,12.9,11.7,34,1.7,hull)
        tower(27.4,20,22,12,9,16,.7,light)
        tower(27,29,18,10.4,9.1,16,1.12,hull)
        bridge(26,31.31,-6.3,14.2,21,2.4)
        box(27,34.55,-3,10.75,1.73,15,hull)
        bridge(25,35.31,-5,11.78,13.75,1.91)
        bridge(25.5,29.87,22.5,12.22,14.47,1.94)
        tower(27,37.26,-2,6.34,5.31,8,.8,light)
        tower(27,37.1,16.47,8.46,4.7,12,.36,deck)
        for(const y of [21.2,29.76,34.3]){
            box(27.4,y,.9,y===21.2?13.29:11.68,.19,y===34.3?15:33,edge)
        }
        for(let j=0;j<14;j++)box(27,35.8,12.14+j*.86,9.7,.13,.15,edge)
        for(let j=0;j<6;j++){
            box(20.88,22.86,15.7+j*2.32,.38,1.01,.88,glass)
            box(20.79,23.38,15.7+j*2.32,.42,.12,1.19,light)
        }
        // Hangar-door recess, transom catwalk, stern lamps and aft supports.
        box(0,9.27,152.24,20.45,8.57,5.6,dark)
        box(0,9.81,154.73,15.52,5.8,1.02,deck)
        for(let i=0;i<8;i++)box(0,7.43+i*.69,155.32,15.4,.094,.16,edge)
        box(0,7,155.54,24.21,.64,4.48,hull)
        box(0,16,156.8,35.9,.4,2.4,light)
        box(0,17.04,157.8,35.9,.117,.126,edge)
        for(let i=-17;i<=17;i+=2)post(i,16.11,157.8,.068,1.01,edge)
        for(const s of [-1,1]){
            for(let j=0;j<4;j++){
                const z=9.4+j*1.81
                box(27+s*3.4,39.66,z+3.74,1.6,1.12,1.44,dark)
                rod((9+j*2)*s,8,151,(14+j*2)*s,17,156,.82,hull)
            }
            box(12.3*s,12.16,154,4.83,2.55,2.8,edge)
            box(12.3*s,13.28,155.34,4.8,.41,.38,accent)
            box(12.3*s,13.02,155.56,4.22,.19,.16,ivory)
            for(const x of [10.5,11.5,12.5,13.5])lamp(x*s,13.11,155.87,0xff7127)
            const x=27+s*5.7
            for(let i=0;i<6;i++){
                box(x,24.1+i*.55,2,.7,.28,5.9,edge)
                box(x,25.06+i*.47,21,.47,.19,9,deck)
            }
            radar(27+s*4.2,35.1,6.97,1.92)
            radar(27+s*2.1,41.71,13.3,1.34)
            post(26+s*4.9,37.3,-6,.112,8,dark)
            lamp(26+s*4.9,45.37,-6,0xff5133)
            for(const z of [-14,27])lamp(27+s*6.3,33.8,z,s===1?0x38fedd:0xff441f)
        }
        mast(27,42.4,-2.45,14)
        mast(27,41.6,18.3,10)
        radar(26.47,37.95,25.1,2.33)
        radar(32.4,21,36.48,2.03)
        radar(-37.5,19.9,-12.6,2.17)
        const number=canvasTex(256,c=>{
            c.font='188px Impact';c.textAlign='center'
            c.fillStyle='#263340';c.fillText('07',131,180)
            c.fillStyle='#e3e6e4';c.fillText('07',127,176)
            c.font='bold 31px Bahnschrift';c.fillText('RESOLUTE',128,221)
        })
        number.colorSpace=T.SRGBColorSpace
        const sign=steel(0xffffff,.12,.66,{map:number,alphaTest:.44})
        mesh(detail,new T.PlaneGeometry(7.6,7.15),sign,27.37,24.91,29.69).rotation.x=-.0777
        mesh(detail,new T.PlaneGeometry(6.62,6.38),sign,21.65,25.36,-7.6).rotation.set(0,-PI/2,-.144,'ZYX')
        for(const s of [-1,1]){
            for(let z=-151;z<156;z+=6){
                lamp(s*13.58,20.12,z,z<-123?0xf9b33c:z>125?0x13ffb4:0xeefbff)
                if((z+151)%12===0)lamp(s*16.88,20.18,z,0x57c7ff)
            }
            for(let z=-151;z<81;z+=7)lamp(s*.65,20.085,z,0x5ff9d7)
            for(let i=0;i<13;i++){
                lamp(s*(i+1),19.95,157.16,0xff4926)
                lamp(s*(i+1),20.08,-162.24,0x18ffad)
            }
            for(const z of [-72,-31,11,55,92]){
                const x=s*(z<0?19.7:20.5)
                box(x,11.91,z,.48,5.67,15.31,edge)
                for(let j=-6;j<7;j+=3)box(x+s*.25,12,z+j,.156,5.59,.39,light)
                box(s*24,16,z,18,1.1,19,deck)
                box(s*24,15.36,z,18,.3,19,edge)
            }
            for(const z of [-133,132]){
                box(s*25,17.24,z,9,2.02,12,deck)
                gun(s*27,18.25,z,Math.sign(z))
                for(let i=0;i<4;i++)post(s*29,18,z+2*i-3,.06,3.16,edge)
            }
            // Tow tractors kept beyond the active runway edge.
            for(const z of s>0?[44,121]:[-1,66,125]){
                const x=s*19.46
                box(x,20.78,z,2.35,.96,4.8,accent)
                box(x,21.56,z+.43,2.19,.68,1.63,glass)
                box(x,21.98,z+.43,2.32,.18,1.82,accent)
                box(x,20.55,z+2.39,2.4,.31,.21,edge)
                box(x,20.93,z+2.43,.96,.3,.1,dark)
                for(const b of [-1,1]){
                    box(x+b*.82,20.96,z+2.43,.37,.21,.1,ivory)
                    box(x+b*.91,21.46,z+1.22,.14,.83,.18,accent)
                }
                for(const j of [-1.45,1.45])rod(x-1.26,20.49,z+j,x+1.26,20.49,z+j,.5,dark,true)
                lamp(x+.72,22.13,z,0xff772a)
            }
        }
    }else{
        tower(0,top,-10,15,6.3,32,1.19,hull)
        tower(0,top+6,-13,13.4,5.4,17,1.52,light)
        bridge(0,17.9,-15.1,12.82,11.68,1.87)
        tower(0,19.84,-12.3,8.94,6.38,8.1,1.94,hull)
        mast(0,26.16,-12.3,8.19)
        radar(0,19.73,-18,1.64)
        for(const z of [5,22]){
            tower(0,7.15,z,12.78,7.36,13,2,hull)
            tower(0,14.5,z,8.39,5.16,6.31,.9,edge)
            box(0,18.64,z,7.31,.77,5.34,accent)
            box(0,19.75,z,6.45,.43,4.77,dark)
        }
        gun(0,top,-48,-1)
        gun(0,top,36,1)
        for(const s of [-1,1]){
            radar(3.9*s,14.1,-3,1.61)
            for(let k=0;k<6;k++)for(let j=0;j<3;j++)box(s*(.93+1.47*j),7.47,-40+2*k,1.26,.48,1.57,edge)
            for(let k=0;k<7;k++)box(s*7.64,10.1,-23+k*3,.21,1.24,1.89,glass)
            for(const z of [-20,29])lamp(s*9,7.6,z,s>0?0x00ff83:0xff1818)
            box(5.7*s,7.29,54,.27,.12,20,ivory)
            box(s*1.87,7.3,54,.65,.12,6,ivory)
            for(const z of [-20,26])box(10*s,6.77,z,.24,.72,9,accent)
            for(let j=0;j<5;j++){
                const z=8+j*1.6
                rod(s*4.46,9.01,z,s*6.2,12.61,z,.66,hostile?0x777e87:0x404953)
                box(s*6.24,12.57,z,1,.21,.85,dark)
            }
            for(const z of [-27,4,24])box(s*8.61,7.65,z,.89,.91,7.41,edge)
            for(let j=0;j<9;j++)box(s*9.91,6.51,-12+j*5,.24,.41,1,dark)
        }
        for(const z of [-46,65])box(0,7.31,z,12,.13,.56,accent)
        box(0,7.3,54,4,.12,.63,ivory)
        for(let i=0;i<24;i++){
            const a=PI*i/12,b=a+PI/12
            rod(5.2*Math.sin(a),7.32,54+5.2*Math.cos(a),5.2*Math.sin(b),7.32,54+5.2*Math.cos(b),.19,ivory)
        }
        lamp(0,8,-74,0xfff4c9)
        lamp(0,8,73,0xff7936)
    }
    const geometry=new T.BufferGeometry()
    for(const [name,array] of [['position',pos],['normal',normals],['color',colors]])geometry.setAttribute(name,new T.Float32BufferAttribute(array,3))
    const uv=[]
    for(let i=0;i<pos.length;i+=3){
        const wall=Math.abs(normals[i+1])<.7
        uv.push(pos[i+(Math.abs(normals[i])>.7?2:0)]/18,pos[i+(wall?1:2)]/18)
    }
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    fleetPaint??=paintedMetal()
    const finish=steel(0xffffff,.21,.62,{vertexColors:true,map:fleetPaint})
    mesh(detail,geometry,finish).name='Hull and superstructure'
    for(const {x,y,z,faces} of gunParts){
        const g=new T.BufferGeometry()
        const unique=[...new Set(faces)]
        for(const [key,source] of Object.entries(geometry.attributes)){
            const values=unique.flatMap(i=>Array.from(source.array.subarray(i*source.itemSize,(i+1)*source.itemSize)))
            g.setAttribute(key,new T.Float32BufferAttribute(values,source.itemSize))
        }
        g.setIndex(faces.map(i=>unique.indexOf(i)))
        g.translate(-x,-y,-z)
        mesh(detail,g,finish,x,y,z).name=z<0?'Bow turret':'Stern turret'
    }
    // At range keep only the hull, island and funnels. Reuse the same vertex buffers.
    const distant=new T.BufferGeometry()
    distant.attributes=geometry.attributes
    distant.setIndex(silhouette)
    lod.addLevel(new T.Mesh(distant,finish),carrier?2180:1560,.1)
    const lights=new T.BufferGeometry()
    lights.setAttribute('position',new T.Float32BufferAttribute(beacons,3))
    lights.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    detail.add(new T.Points(lights,new T.PointsMaterial({map:glowTex,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,size:carrier?2.05:3.7,toneMapped:false})))
    // Bow wave, propeller wash and diverging foam crests in each ship's local frame.
    ship.traverse(o=>{if(o.isMesh)o.layers.enable(1)})
    const foam=mesh(ship,new T.PlaneGeometry(carrier?254:116,carrier?910:430,16,72),new T.ShaderMaterial({
        uniforms:{froth:{value:assets.froth},time:gameTime,storm:skyUniforms.storm,night:skyUniforms.night,breakers:{value:assets.breakers},surf:{value:assets.surf},span:{value:carrier?910:430}},
        transparent:true,depthWrite:false,
        // Prevent the ocean's large triangles from occluding foam at grazing angles.
        polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-5,
        vertexShader:'uniform float storm;'+swellGL+`varying vec2 p;
        void main(){
            p=vec2((uv.x-.5)*2.,1.-uv.y);
            vec4 q=modelMatrix*vec4(position,1.);
            vec4 shore;
            q.y+=swell(q.xz,shore).z*(1.-smoothstep(460.,1650.,length(q.xz-cameraPosition.xz)));
            gl_Position=projectionMatrix*viewMatrix*q;
        }`,
        fragmentShader:foamGL+`varying vec2 p;
        uniform float time,span,storm,night;
        void main(){
            float y=p.y,x=abs(p.x);
            vec2 flow=vec2(p.x*.138*span,y*span-time*13.2);
            float a=texture2D(froth,flow/154.).r-.5;
            float film=foamFilm(flow,vec2(1.65*sign(p.x),3.4),time);
            float flecks=texture2D(froth,(flow+a*2.7)/25.-vec2(0.,time*.056)).r-.5;
            float beam=min(.154,max(0.,(y-.006)*1.25+.046*smoothstep(.006,.034,y)))-.026*smoothstep(.28,.35,y);
            float edge=x-beam-a*.052;
            float contact=(1.-smoothstep(-.03,.30,edge))*(1.-smoothstep(.332,.406,y));
            float wave=x-.601*sqrt(y)-.23*y-a*.066;
            float bow=1.-smoothstep(.007,.032+.105*y,abs(wave));
            float cusp=sin(wave*(52.+17.*y)+flow.y*.15+2.8*a);
            float train=smoothstep(.13,.96,cusp)*(1.-smoothstep(.01,.31,abs(wave+.102)));
            float flank=(1.-smoothstep(.007,.064,abs(edge-.039)))*(1.-smoothstep(.28,.464,y));
            float churn=(1.-smoothstep(.05,.141+y*.184,x+a*.152))*smoothstep(.324,.402,y);
            float turbulence=smoothstep(.04,.79,film+.68*a+.65*flecks);
            float wash=clamp((bow*.8+flank*.88+train*.37+churn*.85)*(.1+.94*turbulence),0.,.97);
            float alpha=wash+contact*.64*(1.-wash);
            vec3 color=mix(vec3(.01,.064,.097),vec3(.86,.957,.96)*(1.-.31*storm),wash/max(.001,alpha));
            gl_FragColor=vec4(color*mix(vec3(1.),vec3(.23,.31,.43),night),alpha*smoothstep(0.,.012,y)*(1.-smoothstep(.405,1.,y)));
        }`
    }),0,.28,carrier?292:139)
    foam.name='Wake'
    foam.rotation.x=-PI/2
    return ship
}
function buildCarrier(){return shipModel(true)}
const fleetTypes=[]
function buildWarship(hostile=false){
    const index=hostile?1:0
    if(!fleetTypes[index])fleetTypes[index]=shipModel(false,hostile)
    return fleetTypes[index].clone()
}

// The near view has its own depth buffer so sub-centimetre details never clip against the seascape.
const cockpit=new T.Scene(),pilotCamera=new T.PerspectiveCamera(Math.atan(.5)*360/PI,1,.05,6)
const consoleBody=new T.Group(),glareshield=new T.Group(),bow=new T.Group(),flightDisplays=[]
const cockpitKey=new T.DirectionalLight()
let gearBay,hookArm,leftTail,rightTail,gearTravel=0,screenTime=-1
function initCockpit(){
    bindAirframe()
    cockpit.add(consoleBody,glareshield,bow)
    cockpit.environment=scene.environment
    cockpit.add(cockpitKey,new T.HemisphereLight(0xc0def9,0x405175,1.32))
    const grain=canvasTex(128,(c,n)=>{
        const p=c.createImageData(n,n)
        for(let i=0;i<p.data.length;i+=4){
            p.data[i]=p.data[i+1]=p.data[i+2]=155+Math.random()*99
            p.data[i+3]=255
        }
        c.putImageData(p,0,0)
    })
    grain.wrapS=grain.wrapT=T.RepeatWrapping
    grain.repeat.set(6,3)
    const housing=steel(0x38424a,.33,.74,{map:grain}),rubber=steel(0x101419,.08,.82)
    const rim=steel(0x556272,.76,.39),fastener=steel(0x8c9396,.66,.3)
    const lamp=color=>new T.MeshBasicMaterial({color,toneMapped:false})
    const amber=lamp(0xff9a43),green=lamp(0x9fffe1),yellow=steel(0xf5a63b,.19)
    function block(group,material,x,y,z,w,h,d){
        return mesh(group,new T.BoxGeometry(w,h,d),material,x,y,z)
    }
    function rail(group,material,a,b,r,sides=10){
        const d=b.clone().sub(a)
        const o=mesh(group,new T.CylinderGeometry(r,r,d.length(),sides),material)
        o.position.copy(a).lerp(b,.5)
        o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize())
    }
    function rivet(group,x,y,z,r=.013){
        rail(group,fastener,V(x,y,z),V(x,y,z+.008),r,6)
        block(group,rubber,x,y,z+.009,.004,r*1.45,.002).rotation.z=3*x+y
    }
    // Laminated canopy arch, seals, centre fasteners and the inner grab rails.
    for(const s of [-1,1]){
        const points=[[1.58,-.87],[1.49,-.17],[1.338,.45],[1.129,.79],[.82,1.002],[.44,1.093],[0,1.117]]
        for(const [size,z,r,m] of [[1,-2,.073,housing],[1.033,-1.96,.017,rim],[.954,-2,.021,rubber],[.946,-2.07,.011,fastener]]){
            const curve=new T.CatmullRomCurve3(points.map(([x,y])=>V(x*s*size,y*size,z)))
            mesh(bow,new T.TubeGeometry(curve,37,r,9),m)
            if(m===housing)for(let i=0;i<13;i++){
                const p=curve.getPointAt((i+.37)/13)
                rivet(bow,p.x,p.y,z+.069,.014)
            }
        }
        rail(bow,rubber,V(s*1.468,-.56,-1.987),V(s*1.357,.064,-1.987),.051)
        rail(bow,rim,V(s*1.405,-.474,-1.925),V(s*1.33,-.024,-1.925),.027)
        for(let i=0;i<3;i++){
            const x=s*(1.386-.017*i),y=-.392+i*.102
            rail(bow,housing,V(x,y,-1.925),V(x-.012*s,y+.069,-1.925),.03)
        }
    }
    batch(bow)
    // Clear combiner with bevelled corners and two mounting posts.
    const lens=new T.Shape()
    const outline=[[-.37,-.507],[-.455,.286],[-.34,.417],[.34,.417],[.455,.286],[.37,-.507]]
    for(const [i,[x,y]] of outline.entries()){
        if(!i)lens.moveTo(x,y)
        else{
            lens.lineTo(x,y)
            const [px,py]=outline[i-1]
            rail(glareshield,rim,V(px,py,-2.33-py*.14),V(x,y,-2.33-y*.14),.0042)
        }
    }
    const glass=new T.MeshBasicMaterial({transparent:true,color:0x39a7a1,opacity:.087,depthWrite:false,side:T.DoubleSide,toneMapped:false})
    mesh(glareshield,new T.ShapeGeometry(lens),glass,0,0,-2.33).rotation.x=-.14
    for(const s of [-1,1]){
        rail(glareshield,rubber,V(s*.315,-.473,-2.2),V(s*.379,-.298,-2.285),.029)
        rail(glareshield,rim,V(s*.315,-.473,-2.192),V(s*.379,-.298,-2.27),.017)
        rivet(glareshield,s*.366,-.347,-2.244)
        for(let j=0;j<5;j++)block(glareshield,green,s*.351,-.134+j*.066,-2.309,j===2?.055:.022,.003,.002)
    }
    batch(glareshield)
    // Use a single material batch for the instrument panel, even on the canted side stations.
    block(consoleBody,rubber,0,-.94,-2.31,2.25,.827,.364)
    block(consoleBody,housing,0,-.532,-2.25,.676,.196,.32)
    block(consoleBody,rim,0,-.44,-2.226,.633,.017,.263)
    block(consoleBody,rubber,0,-.448,-2.052,.667,.026,.059)
    for(const s of [-1,1]){
        block(consoleBody,housing,.86*s,-.58,-2.246,1.035,.134,.335).rotation.z=-s*.184
        block(consoleBody,rubber,.805*s,-.513,-1.942,1.018,.052,.056).rotation.z=-s*.184
        block(consoleBody,rim,.803*s,-.497,-1.956,1.007,.008,.042).rotation.z=-s*.184
        block(consoleBody,housing,s*1.686,-1.093,-2.133,1.223,.624,.456).rotation.z=-s*.138
        block(consoleBody,rubber,s*1.681,-.784,-1.896,1.226,.065,.074).rotation.z=-s*.138
        for(let i=0;i<4;i++)block(consoleBody,i===0?amber:green,s*(.474+i*.063),-.456-i*.011,-1.909,.047,.009,.006).rotation.z=-s*.184
        for(let i=0;i<6;i++){
            const x=s*(1.126+.097*i)
            block(consoleBody,rubber,x,-.807-i*.013,-1.892,.084,.065,.039)
            rail(consoleBody,fastener,V(x,-.824-i*.013,-1.887),V(x,-.773-i*.013,-1.831),.012)
            block(consoleBody,i%3===1?amber:green,x,-.869-i*.013,-1.872,.031,.009,.016)
        }
        for(let i=0;i<11;i++){
            const p=i*.031
            rail(consoleBody,i%2?yellow:rubber,V(s*(1.284+p*.35),-.899+p*.998,-1.824),V(s*(1.295+p*.35),-.868+p*.998,-1.824),.03)
        }
        for(const y of [-.899,-.555]){
            const x=s*(1.284+(y+.899)*.35)
            rail(consoleBody,rubber,V(x,y,-2.036),V(x,y,-1.799),.049)
            rivet(consoleBody,x,y,-1.799,.024)
        }
    }
    for(let i=-4;i<=4;i++)block(consoleBody,rubber,i*.041,-.493,-2.077,.027,.042,.034)
    for(const s of [-1,1]){
        rivet(consoleBody,s*.291,-.491,-2.079,.016)
        block(consoleBody,s<0?green:amber,s*.233,-.49,-2.057,.063,.013,.024)
    }
    for(const i of [-1,0,1]){
        const panel=new T.Group()
        panel.position.set(i*.702,i?-.784:-.748,i?-1.996:-2.043)
        panel.rotation.set(-.087,-i*.197,0,'YXZ')
        block(panel,housing,0,0,-.045,.711,.488,.115)
        block(panel,rim,0,0,.016,.635,.397,.019)
        block(panel,rubber,0,0,.026,.619,.388,.013)
        for(const s of [-1,1]){
            for(let j=-3;j<=3;j++){
                block(panel,rubber,j*.076,s*.218,.018,.056,.038,.031)
                block(panel,j===-2?green:fastener,j*.076,s*.218,.035,.026,.004,.003)
            }
            for(let j=-2;j<=2;j++){
                block(panel,rubber,s*.332,j*.066,.019,.035,.049,.034)
                block(panel,fastener,s*.332,j*.066,.038,.004,.022,.002)
            }
            rivet(panel,s*.325,.21,.034,.014)
            rail(panel,rubber,V(s*.296,-.211,.025),V(s*.296,-.211,.073),.042,16)
            block(panel,fastener,s*.296,-.198,.074,.005,.028,.002)
        }
        const map=canvasTex(448,c=>{c.canvas.height=264})
        map.colorSpace=T.SRGBColorSpace
        map.generateMipmaps=false
        map.minFilter=T.LinearFilter
        flightDisplays.push(map)
        mesh(panel,new T.PlaneGeometry(.603,.36),new T.MeshBasicMaterial({map,toneMapped:false}),0,0,.034)
        panel.updateMatrix()
        for(const part of [...panel.children]){
            part.applyMatrix4(panel.matrix)
            consoleBody.add(part)
        }
    }
    batch(consoleBody)
}
function updateCockpit(dt){
    const f=flight,airborne=mode==='air'
    const extension=airborne&&f.gear?1:0
    if(!airborne||f.phase==='deck')gearTravel=extension
    else gearTravel=clamp(gearTravel+Math.sign(extension-gearTravel)*dt*1.15)
    gearBay.visible=gearTravel>0
    for(const [i,leg] of gearBay.children.entries()){
        leg.rotation.x=(i===0?-1:1)*1.48*(1-gearTravel)
    }
    hookArm.visible=airborne&&!f.field&&gearTravel>0&&f.phase!=='deck'&&f.phase!=='launch'
    hookArm.rotation.x=.62*gearTravel
    const pitch=airborne?f.pitch:0,bank=airborne?f.bank:0
    const pressure=airborne&&f.hydraulic?.48:1
    leftTail.rotation.x=(-.167*pitch-.122*bank)*pressure
    rightTail.rotation.x=(-.167*pitch+.122*bank)*pressure
    if(!airborne||view!==1){screenTime=-1;return}
    cockpitKey.color.copy(sun.color)
    cockpitKey.intensity=.26+sun.intensity*.81
    cockpitKey.position.copy(sunDir).transformDirection(camera.matrixWorldInverse)
    cockpitKey.position.y+=.46
    if(pilotCamera.aspect!==A){
        pilotCamera.aspect=A
        pilotCamera.updateProjectionMatrix()
    }
    bow.scale.x=Math.max(.322,A/1.778)
    glareshield.scale.x=clamp(A/.945,.445,1.11)
    const scale=clamp(A/1.188,.37,.965)
    consoleBody.scale.x=scale
    consoleBody.scale.y=scale
    consoleBody.position.y=(scale-1)*.84
    glareshield.position.y=consoleBody.position.y*.52
    cockpit.rotation.z=smooth(cockpit.rotation.z,-.027*bank,6,dt)
    cockpit.position.x=smooth(cockpit.position.x,-.014*bank,5,dt)
    cockpit.position.y=smooth(cockpit.position.y,(f.boost?-.009:0)+Math.sin(elapsed*68)*Math.max(0,f.shake)*.055,13,dt)
    if(f.time<screenTime||f.time-screenTime>.065){
        screenTime=f.time
        refreshInstruments(f)
    }
}
function renderCockpit(){
    if(mode!=='air'||view!==1)return
    const autoClear=renderer.autoClear
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(cockpit,pilotCamera)
    renderer.autoClear=autoClear
}

function refreshInstruments(f){
    const cyan='#81ffde',paper='#ebfaff',blue='#8bd9ff',orange='#ffad51',danger='#ff7261',bg='#051922'
    const c=flightDisplays.map(t=>t.image.getContext('2d'))
    let g
    const rect=(x,y,w,h,col=bg)=>{g.fillStyle=col;g.fillRect(x,y,w,h)}
    function label(s,x,y,size=22,col=paper,align='center'){
        g.fillStyle=col
        g.font='bold '+size+'px Consolas, monospace'
        g.textAlign=align
        g.fillText(s,x,y)
    }
    function path(points,col,width=2){
        g.strokeStyle=col;g.lineWidth=width
        g.beginPath()
        for(const [x,y] of points)g.lineTo(x,y)
        g.stroke()
    }
    function arc(x,y,r,col,w=2,a=0,b=PI*2){
        g.strokeStyle=col;g.lineWidth=w;g.beginPath()
        g.arc(x,y,r,a,b)
        g.stroke()
    }
    function bar(x,y,width,k,col){
        rect(x,y,width,9,'#1c424c')
        rect(x,y,width*clamp(k),9,col)
    }
    for(const screen of flightDisplays)screen.needsUpdate=true
    // Relative-bearing plan view, clipped to the same range as the chase radar.
    g=c[0]
    rect(0,0,448,264)
    g.save()
    g.translate(224,136)
    g.beginPath();g.arc(0,0,119,0,PI*2);g.clip()
    g.save()
    g.rotate(-f.heading)
    const px=119/3370
    g.globalAlpha=.29
    g.drawImage(assets.coast.image,(-worldWidth*.5-player.position.x)*px,(-worldWidth*.5-player.position.z)*px,worldWidth*px,worldWidth*px)
    g.restore()
    for(let i=1;i<=3;i++)arc(0,0,i*39,i===3?cyan:'#407d79')
    for(let i=0;i<4;i++){
        path([[-119,0],[119,0]],'#447878')
        g.rotate(PI/4)
    }
    const sweep=f.time*1.7
    for(let i=0;i<12;i++){
        const a=sweep-i*.028
        g.globalAlpha=(12-i)/20
        path([[0,0],[Math.sin(a)*119,-Math.cos(a)*119]],cyan,4)
    }
    g.globalAlpha=1
    if(f.adventure&&f.phase==='combat'&&destination()&&!f.encounter){
        const point=destination(),a=Math.atan2(point.x-player.position.x,player.position.z-point.z)-f.heading
        const r=Math.min(105,px*range(point))
        arc(Math.sin(a)*r,-Math.cos(a)*r,8,orange,4)
    }
    for(const e of enemies){
        const d=e.obj.position.clone().sub(player.position)
        const theta=Math.atan2(d.x,-d.z)-f.heading
        const r=Math.min(105,px*Math.hypot(d.x,d.z)),x=Math.sin(theta)*r,y=-Math.cos(theta)*r
        if(target===e)arc(x,y,13,cyan,3)
        rect(x-6,y-6,12,12,danger)
    }
    path([[-10,11],[0,-10],[10,11],[0,6],[-10,11]],paper,4)
    g.restore()
    label('RDR',51,34,25,cyan)
    label('3.4KM',51,63,21,blue)
    label('TRK',392,34,22,blue)
    label(String(enemies.length).padStart(2,'0'),393,75,37,orange)
    label('CVN',48,208,21,blue)
    label(Math.ceil(f.fleetHP??100)+'%',48,241,27,cyan)
    label(target?(f.lock>=1?'LOCK':'ACQ'):'SCAN',394,238,22,f.lock>=1?cyan:orange)
    // Pitch ladder rotates around the fixed aircraft symbol.
    g=c[1]
    rect(0,0,448,264)
    g.save()
    g.translate(224,128)
    g.rotate(-f.bank)
    g.translate(0,148*f.pitch)
    rect(-440,-565,880,565,'#1c729a')
    rect(-440,0,880,565,'#81523d')
    rect(-440,-2,880,4,paper)
    for(let i=-9;i<=9;i++){
        if(i===0)continue
        const y=-i*PI*148/18,w=i%2?36:68
        rect(-w,y-1,w*2,2,paper)
        if(i%2===0)label(Math.abs(i)*10,w+20,y+6,17)
    }
    g.restore()
    for(const s of [-1,1]){
        path([[224+s*64,128],[224+s*21,128],[224+s*15,138]],bg,11)
        path([[224+s*64,128],[224+s*21,128],[224+s*15,138]],'#ffdb4e',6)
    }
    rect(219,123,10,10,'#ffdb4e')
    rect(0,0,448,37)
    rect(0,222,448,42)
    label('KM/H',62,26,22,cyan)
    label('ALT M',389,26,22,cyan)
    label(String((360+Math.round(f.heading*180/PI)%360)%360).padStart(3,'0')+'Â°',224,27,28)
    rect(0,95,129,64)
    rect(319,95,129,64)
    label(Math.round(f.speed*3.6),64,142,43)
    label(Math.round(player.position.y),384,142,42)
    label(f.gear?'GEAR DN':'GEAR UP',74,250,23,f.gear?cyan:blue)
    label(f.adventure&&f.phase==='combat'&&!f.encounter?'NAV':f.phase?.toUpperCase()||'NAV',339,250,23,orange)
    // Compressor speed and weapon readiness.
    g=c[2]
    rect(0,0,448,264)
    const power=clamp(.42+f.speed*.00172)*remainingPower(f)
    const powerColor=f.boost?orange:cyan
    arc(104,112,77,'#264652',14,.78*PI,2.22*PI)
    arc(104,112,77,powerColor,14,.78*PI,(.78+power*1.44)*PI)
    for(let i=0;i<=10;i++){
        const a=(.78+i*.144)*PI
        path([[104+Math.cos(a)*62,112+Math.sin(a)*62],[104+Math.cos(a)*69,112+Math.sin(a)*69]],blue)
    }
    label(Math.round(power*100)+'%',104,127,39,powerColor)
    label(f.fire?'ENG FAIL':f.boost?'AB':'RPM',104,169,24,f.fire?danger:paper)
    label('HULL '+Math.ceil(f.hp)+'%',104,211,24)
    bar(26,229,156,f.hp*.01,f.hp<=30?danger:cyan)
    rect(209,16,2,232,'#285260')
    label(activeJet.weapon.toUpperCase(),234,61,24,blue,'left')
    label('0'+f.missiles,377,65,48,f.cool>0?orange:cyan)
    const cell=192/activeJet.ammo
    for(let i=0;i<activeJet.ammo;i++)rect(235+i*cell,83,cell-6,10,i<f.missiles?cyan:'#2c4848')
    label('FLR',234,139,25,blue,'left')
    label(f.flares>0?Math.ceil(f.flares)+' S':'RDY',374,139,30,f.flares>0?orange:cyan)
    label('GUN',234,205,25,blue,'left')
    label(f.overheat?'HOT':Math.round(100*clamp(1-f.heat))+'%',373,205,28,f.overheat?danger:cyan)
    bar(234,229,186,1-f.heat,f.overheat?danger:cyan)
}

// Each plume is integrated in local space. Its material moves with the rising gas,
// while the slower outer folds curl back down in the surrounding air.
const noiseVolumeGL=`
float noise3(vec3 p){
    vec3 a=floor(p),b=fract(p);
    b=b*b*(3.-2.*b);
    vec2 st=a.xy+vec2(37.,17.)*a.z+b.xy;
    vec2 pair=texture2D(field,(st+.5)/256.).rg;
    return mix(pair.x,pair.y,b.z)*2.-1.;
}
`
const volumeVertex=`
varying vec3 surface,eye;
void main(){
    surface=position;
    eye=(cameraPosition-modelMatrix[3].xyz)/vec3(modelMatrix[0].x,modelMatrix[1].y,modelMatrix[2].z);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const volumeFragment=`
uniform sampler2D field;
uniform float age,seed,opacity,detail,storm,flash,dusk,night,steam,lean,stretch;
uniform vec3 sun;
uniform vec4 lobes[7];
varying vec3 surface,eye;
`+noiseVolumeGL+`
float shape(vec3 p){
    float body=.19-dot(p,p);
    for(int j=0;j<7;j++){
        vec3 d=p-lobes[j].xyz;
        body=max(body,lobes[j].w-dot(d,d));
    }
    return body;
}
void main(){
    bool within=all(lessThan(abs(eye),vec3(1.)));
    if(gl_FrontFacing==within)discard;
    vec3 dir=normalize(surface-eye);
    float closest=-dot(dir,eye);
    vec3 mid=eye+dir*closest;
    float h=1.-dot(mid,mid);
    if(h<=0.)discard;
    float start=max(0.,closest-sqrt(h));
    float ds=(closest+sqrt(h)-start)/detail;
    // Stratify about the ray midpoint. Keep the offset small so the smoke
    // remains coherent when the camera circles a blast in slow motion.
    float jitter=texture2D(field,gl_FragCoord.xy/256.).r-.5;
    vec3 p=eye+dir*(start+ds*(.5+.085*jitter));
    vec3 toward=normalize(sun/vec3(1.,stretch,1.));
    float rim=pow(max(0.,dot(normalize(dir*vec3(1.,stretch,1.)),sun)),5.);
    vec3 daylight=mix(vec3(1.,.962,.903),vec3(1.19,.65,.38),dusk);
    daylight*=mix(vec3(1.),vec3(.41,.57,.85),night);
    float direct=(1.-.82*storm)*(1.-.52*night);
    float run=log(1.+age*1.2);
    float rise=.23*age+.56*run;
    float cool=smoothstep(.35,2.1,age);
    float erosion=.14*smoothstep(1.7,7.5,age);
    vec4 accum=vec4(0.);
    for(int i=0;i<42;i++){
        if(float(i)>=detail||accum.a>.992)break;
        vec3 x=p;
        p+=dir*ds;
        x.xz-=vec2(1.,.39)*lean*x.y;
        // Entrained air rolls over the cap. Heating stretches the centre faster than the edge.
        if(dot(x,x)>.932)continue;
        float radius2=dot(x.xz,x.xz);
        vec3 flow=x*3.64;
        flow.y-=rise-.32*sin(6.2*radius2-run*1.8+seed);
        flow.xz+=x.xz*(.56*sin(x.y*5.4-run*2.8+seed));
        flow+=seed;
        float a=noise3(flow);
        vec3 warp=vec3(a,noise3(flow.yzx+12.3),noise3(flow.zxy-9.4));
        vec3 q=x+warp*(.12+.034*cool);
        float body=shape(q);
        if(body<-.169)continue;
        vec3 w=flow*2.32+warp*.88;
        float n=noise3(w);
        w=w.zxy*2.09+vec3(3.5,-1.,run*.83)+n*.34;
        float n2=noise3(w);
        w=w.yzx*2.15+vec3(1.8,run*1.42,2.);
        float n3=noise3(w);
        float fine=detail>20.?noise3(w*2.13+run):0.;
        // Erode along folds, leaving dense pockets and fine, translucent tatters.
        float folds=.071-.134*abs(n)-.074*abs(n2)-.032*abs(n3)-.018*abs(fine);
        float density=body+folds+.078*a+.051*n+.027*n2+.012*n3-erosion;
        if(density<=0.)continue;
        float edge=1.-smoothstep(.75,.99,dot(x,x));
        float alpha=1.-exp(-density*edge*ds*97.*opacity);
        if(alpha<.001)continue;
        // Optical depth at two distances gives small shadows on the folds as
        // well as broad shadows cast by one billow on another.
        float facing=shape(q+toward*.125)+.092*noise3(warp*.88+flow*2.32+toward*.91)-erosion;
        float cover=shape(q+toward*.34)+.071*noise3(flow+toward*1.18)-erosion;
        float trans=exp(-16.*max(0.,facing)-13.*max(0.,cover+.009));
        float smallShadow=noise3(w+.54*toward.yzx);
        float sunSide=clamp(.6+1.8*(density-facing)+.52*(abs(smallShadow)-abs(n3))+.31*n2+.23*fine,0.,1.);
        float sky=clamp(.46+.88*x.y-1.14*density+.39*n2+.21*fine+.24*n3,0.,1.);
        float scatter=.64*trans*sunSide+rim*.22*exp(-density*14.);
        vec3 soot=vec3(.031,.035,.043)+sky*vec3(.15,.158,.177);
        soot*=1.-.61*night-.19*storm;
        soot+=daylight*direct*scatter*(.63+.25*sky);
        soot+=flash*vec3(.28,.32,.42);
        vec3 vapor=mix(vec3(.38,.47,.55),vec3(.99,1.,1.),.27+.5*sky+.22*trans);
        vapor*=1.-.66*night-.19*storm;
        soot=mix(soot,vapor,steam);
        float fuel=1.02-.85*age-1.04*length(q*vec3(1.,.93,1.))+.42*a+.415*n+.247*n2+.146*n3+.087*fine;
        float hot=smoothstep(-.04,.37,fuel);
        vec3 flame=mix(vec3(.65,.084,.012),vec3(1.39,.418,.025),smoothstep(.03,.52,fuel));
        flame=mix(flame,vec3(1.63,1.29,.76),smoothstep(.39,.94,fuel));
        // Internal light is strongest in gaps between the cool outer lobes.
        float radiance=exp(-2.43*age)*(1.-steam);
        soot+=vec3(.88,.238,.049)*radiance*clamp(.61+2.*density-.59*x.y,0.,1.);
        vec3 color=mix(soot,flame,hot*(1.-steam));
        accum+=vec4(color,1.)*alpha*(1.-accum.a);
    }
    if(accum.a<.004)discard;
    gl_FragColor=vec4(accum.rgb/accum.a,accum.a);
}`

function createBlastVolume(kind){
    const steam=kind==='water',seed=Math.random()*83
    const lobes=Array.from({length:7},()=>new T.Vector4())
    const uniforms={...skyUniforms,field:{value:noiseField},sun:{value:sunDir},seed:{value:seed},
        age:{value:0},opacity:{value:1},detail:{value:30},lobes:{value:lobes},
        steam:{value:steam?1:0},lean:{value:0},stretch:{value:1}}
    const material=new T.ShaderMaterial({
        uniforms,vertexShader:volumeVertex,fragmentShader:volumeFragment,
        transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
    })
    const cloud=mesh(scene,volumeBox,material)
    cloud.renderOrder=1.2
    cloud.userData.curls=lobes.map((v,i)=>{
        const a=seed+i*2.4
        return {x:Math.cos(a),z:Math.sin(a),r:.263+Math.random()*.144,
            distance:.28+.17*Math.random(),level:(i-2.8)*.098+.095*(Math.random()-.5),speed:.57+Math.random()*.6}
    })
    // Select the step count for the actual view, including the inset or expanded action camera.
    cloud.onBeforeRender=(renderer,scene,cam)=>{
        const range=cloud.position.distanceTo(cam.position)/cloud.scale.x
        const steps=quality<.65?16:quality<.9?25:38
        uniforms.detail.value=range<1.8||range>32?Math.min(steps,17):range>14||kind==='impact'?Math.min(steps,23):steps
    }
    return cloud
}
function risePlume(b,dt){
    const {cloud,origin,kind,scale,age:t}=b,u=cloud.material.uniforms
    const ship=kind==='ship'||kind==='secondary'
    const steam=kind==='water',age=t/(.76+.24*scale)
    const spread=1-Math.exp(-age*6.1)
    const radius=scale*(5+27*spread+8.3*Math.sqrt(t))*(ship?.91:1)
    const stretch=1+(ship?.36:steam?.62:.23)*(1-Math.exp(-t*.78))
    const lift=scale*(4.4*spread+(ship?10.5:10.2)*t/(1+.051*t))
    b.drift+=(4.5+14.7*weather.wind)*(1-Math.exp(-2.3*t))*dt
    cloud.position.copy(origin).addScaledVector(b.carry,1-Math.exp(-t))
    cloud.position.x+=b.drift
    cloud.position.z+=b.drift*.39
    cloud.position.y+=lift
    cloud.scale.set(radius,radius*stretch,radius)
    u.stretch.value=stretch
    u.age.value=age
    u.lean.value=clamp(.46*b.drift/radius,0,.39)
    const fade=clamp((t/b.life-.18)/.82)
    u.opacity.value=(1-fade*fade*(3-2*fade))*Math.exp(-.16*t)*(steam?.34:kind==='impact'?.51:1)
    for(const [i,lobe] of u.lobes.value.entries()){
        const part=cloud.userData.curls[i],advance=age*part.speed
        const distance=part.distance*(.38+.62*spread)
        const r=part.r*(1+.1*Math.sin(advance+part.level*9))
        const y=part.level*(.46+.54*spread)+.104*Math.sin(advance*.85+i*2.4)
        lobe.set(part.x*distance,y,part.z*distance,r*r)
    }
    return age
}

// One strip follows the path of a burning part. Store the position and age of
// each parcel so wind moves the old end of the trail independently of the wreck.
const smokeStreams=new Map(),streamCount=98
const streamVertex=`
attribute vec3 along;
attribute vec4 parcel;
varying vec4 flow;
varying float lightSide;
uniform vec3 sun;
void main(){
    vec3 point=(modelMatrix*vec4(position,1.)).xyz;
    vec3 across=cross(along,cameraPosition-point);
    across*=inversesqrt(max(.00001,dot(across,across)));
    lightSide=dot(across,sun);
    point+=across*parcel.x*parcel.w;
    flow=parcel;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`
const streamFragment=`
varying vec4 flow;
varying float lightSide;
uniform sampler2D field;
uniform float seed,night,dusk,storm,flash,deck,life,heat;
`+noiseVolumeGL+`
void main(){
    float u=flow.x,t=flow.y,a=t/life;
    vec3 p=vec3(flow.z,u*1.43,seed+t*.47);
    float f=noise3(p+vec3(.1*t,0.,2.3));
    p.y+=.67*f;
    float n=noise3(2.23*p+vec3(1.2,.5,t*.66));
    float m=noise3(p.zxy*4.82+vec3(.5*t,n,.33));
    float k=noise3(p*10.73+vec3(.4,1.27*t,f));
    float wisps=f*.19+n*.29+m*.166+k*.071;
    float thick=.72-abs(u+.205*f+.124*n)+wisps;
    float fade=(1.-smoothstep(.16,1.,a))*(1.-smoothstep(.66,1.,abs(u)));
    float d=smoothstep(-.04,.77,thick);
    if(d*fade<.008)discard;
    float shade=clamp(.2+.44*abs(u)+.34*u*lightSide-.25*d+.36*wisps+.16*m+.065*k,0.,1.);
    vec3 smoke=mix(vec3(.051,.052,.064),vec3(.405,.409,.417),shade);
    smoke*=mix(vec3(1.),vec3(.58,.71,.95),night)*(1.-.23*storm);
    smoke+=vec3(.15,.064,.012)*dusk*shade+flash*.32;
    float tongue=heat*(1.-smoothstep(0.,mix(.146,.76,deck),t));
    float fire=smoothstep(.13,.75,tongue*(.81+.53*n+.33*m+.14*k)-.33*abs(u));
    vec3 orange=mix(vec3(1.,.187,.015),vec3(1.31,.9,.29),smoothstep(.6,1.,fire)*d);
    vec3 color=mix(smoke,orange,fire)+vec3(.31,.039,.003)*tongue;
    gl_FragColor=vec4(color,d*fade*(.39+.57*heat));
}`
function makeStream(owner,size,deck,heat){
    const count=streamCount*2,index=[]
    const geometry=new T.BufferGeometry()
    for(const [key,n] of [['position',3],['along',3],['parcel',4]]){
        const attr=new T.BufferAttribute(new Float32Array(count*n),n)
        geometry.setAttribute(key,attr.setUsage(T.DynamicDrawUsage))
    }
    for(let i=0;i<count-2;i+=2)index.push(i,i+1,i+2,i+2,i+1,i+3)
    geometry.setIndex(index)
    geometry.setDrawRange(0,0)
    const life=deck?5.4:1.57+heat*1.78,seed=Math.random()*47
    const uniforms={...skyUniforms,sun:{value:sunDir},field:{value:noiseField},life:{value:life},
        heat:{value:heat},deck:{value:deck?1:0},seed:{value:seed}}
    const mat=new T.ShaderMaterial({uniforms,vertexShader:streamVertex,fragmentShader:streamFragment,
        side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false})
    const obj=mesh(scene,geometry,mat)
    // Distant cloud banks render first, then the trails, then the blast core.
    obj.renderOrder=deck?1.2:1.1
    obj.frustumCulled=false
    const stream={obj,deck,life,seed,size,points:[],source:V(),last:V(),fresh:false,clock:0,dist:0}
    smokeStreams.set(owner,stream)
    return stream
}
function exhaustSmoke(owner,p,size,deck=false,heat=1){
    let stream=smokeStreams.get(owner)
    if(!stream){
        if(smokeStreams.size>=24)return
        stream=makeStream(owner,size,deck,heat)
        stream.last.copy(p)
    }
    stream.source.copy(p)
    stream.fresh=true
    stream.size=size
}
function dropStream(key,s){
    s.obj.removeFromParent()
    s.obj.geometry.dispose()
    s.obj.material.dispose()
    smokeStreams.delete(key)
}
function tickSmokeStreams(dt){
    const tangent=V()
    for(const [owner,s] of smokeStreams){
        const {points,obj,source,deck,life,seed}=s
        if(dt>=life){dropStream(owner,s);continue}
        const loft=(deck?15.6:4.8)*(1+.04*s.size)
        for(const knot of points){
            const age=knot.age+=dt
            const w=(4.6+weather.wind*15)*(1-Math.exp(-age*2.6))
            knot.p.x+=dt*(w+(deck?2.1:1.7)*Math.sin(knot.u*.67+age*1.45))
            knot.p.z+=dt*(w*.39+1.45*Math.sin(knot.u*.83+age*.93))
            knot.p.y+=dt*loft*(.95+.18*Math.sin(knot.u*.73+age))
        }
        while(points.length&&points.at(-1).age>=life)points.pop()
        if(s.fresh){
            const delta=source.distanceTo(s.last)
            s.dist+=(deck?dt*loft:delta)/(s.size*1.33)
            s.last.copy(source)
            s.clock+=dt
            if(!points.length||s.clock>=life/(streamCount-3)){
                s.clock=0
                points.unshift({p:source.clone(),age:0,u:s.dist+seed})
                if(points.length>streamCount)points.pop()
            }
            const tip=points[0]
            tip.p.copy(source)
            tip.age=0
            tip.u=s.dist+seed
            s.fresh=false
        }
        if(!points.length){dropStream(owner,s);continue}
        const g=obj.geometry,{position,along,parcel}=g.attributes
        obj.visible=points.length>=2
        if(!obj.visible)continue
        obj.position.copy(points[points.length>>1].p)
        for(let i=0;i<points.length;i++){
            const {p,u,age}=points[i]
            tangent.subVectors(points[Math.max(0,i-1)].p,points[Math.min(i+1,points.length-1)].p).normalize()
            const span=s.size*((deck?.74:.37)+(deck?1.69:1.24)*Math.sqrt(age))*(1+.115*Math.sin(u*1.6+age*2))
            const taper=i===points.length-1?.04:i===points.length-2?.69:1
            for(let j=i*2;j<=i*2+1;j++){
                position.setXYZ(j,p.x-obj.position.x,p.y-obj.position.y,p.z-obj.position.z)
                along.setXYZ(j,tangent.x,tangent.y,tangent.z)
                parcel.setXYZW(j,j%2?1:-1,age,u,span*taper)
            }
        }
        for(const attr of [position,along,parcel])attr.needsUpdate=true
        g.setDrawRange(0,6*(points.length-1))
    }
}

const flight={},keys=new Set(),stick={x:0,y:0,active:false}
const enemies=[],rockets=[],effects=[],trails=[],exhausts=[],formation=new T.Group()
const ahead=V(),side=V(),flightAxis=V(0,0,1),offset=V()
let smokeTex,smokeMaterial,shotGeometry,fireGeometry,trailTex
let target=null,mode='loading',dragging=null,elapsed=0,view=0
function forward(h,p=0){
    return V(Math.sin(h)*Math.cos(p),Math.sin(p),-Math.cos(h)*Math.cos(p))
}
function face(obj,h,p,b){
    obj.rotation.set(p,-h,-b,'YXZ')
}
function angle(a){return Math.atan2(Math.sin(a),Math.cos(a))}
function distanceTo(e){return e.obj.position.distanceTo(player.position)}
function bearing(e){return e.obj.position.clone().sub(player.position).normalize().dot(ahead)}
function linePath(obj,local,count,width,alpha){
    const g=new T.BufferGeometry()
    const coords=new T.BufferAttribute(new Float32Array(count*6),3)
    g.setAttribute('position',coords)
    const c=[],index=[],uv=[]
    for(let i=0;i<count;i++){
        const a=i/(count-1)
        for(let k=0;k<2;k++)c.push(.82,.91,1,alpha*(1-a)**2)
        uv.push(0,a,1,a)
        const j=i*2
        if(i)index.push(j-2,j-1,j,j,j-1,j+1)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(c,4))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    const l=mesh(scene,g,new T.MeshBasicMaterial({map:trailTex,vertexColors:true,depthWrite:false,transparent:true,side:T.DoubleSide,toneMapped:false}))
    l.frustumCulled=false
    const t={obj,local,l,coords,width,history:[],dt:0}
    trails.push(t)
    return t
}
function streaks(dt){
    for(const t of trails){
        if(!t.obj.visible&&t.obj!==player)continue
        const p=t.local.clone().multiply(t.obj.scale).applyQuaternion(t.obj.quaternion).add(t.obj.position)
        t.dt-=dt
        if(t.dt<=0||!t.history.length){
            t.history.unshift(p)
            t.dt=.031
            if(t.history.length>t.coords.count/2)t.history.pop()
        }
        t.l.material.opacity=t.obj===player?clamp(.06+Math.abs(flight.bank)*1.15+(flight.boost?.48:0)):1
        t.history[0]=p
        const tangent=V(),cross=V(),delta=V()
        for(let i=0;i<t.history.length;i++){
            const pt=t.history[i]
            tangent.subVectors(pt,t.history[i+1]||t.history[i-1]||pt)
            if(i===t.history.length-1)tangent.negate()
            cross.crossVectors(tangent,delta.subVectors(camera.position,pt)).normalize().multiplyScalar(t.width*(.55+i*.063))
            t.coords.setXYZ(i*2,pt.x+cross.x,pt.y+cross.y,pt.z+cross.z)
            t.coords.setXYZ(i*2+1,pt.x-cross.x,pt.y-cross.y,pt.z-cross.z)
        }
        t.l.geometry.setDrawRange(0,Math.max(0,t.history.length-1)*6)
        t.coords.needsUpdate=true
    }
}
function clearTrails(obj){
    for(let i=trails.length-1;i>=0;i--){
        const trail=trails[i]
        if(obj&&trail.obj!==obj)continue
        scene.remove(trail.l)
        trail.l.geometry.dispose()
        trail.l.material.dispose()
        trails.splice(i,1)
    }
}
function initEffects(){
    initBursts()
    smokeTex=assets.vapor.clone()
    smokeTex.repeat.set(.5,.5)
    smokeTex.needsUpdate=true
    smokeMaterial=new T.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false,color:0x645953})
    shotGeometry=new T.BoxGeometry(1,1,1)
    trailTex=canvasTex(64,(ctx,n)=>{
        const g=ctx.createLinearGradient(0,0,n,0)
        for(const [k,a] of [[0,0],[.29,.38],[.5,.87],[.71,.38],[1,0]])g.addColorStop(k,'rgba(255,255,255,'+a+')')
        ctx.fillStyle=g
        ctx.fillRect(0,0,n,n)
    })
    fireGeometry=new T.CylinderGeometry(.228,.585,1,24,8,true).rotateX(PI/2)
    const colors=[]
    for(let i=0;i<fireGeometry.attributes.position.count;i++){
        const u=fireGeometry.attributes.position.getZ(i)+.5
        colors.push(.21+.51*(1-u)**3,.5,1,(1-u)**1.42)
    }
    fireGeometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
    const ring=canvasTex(128,(c,s)=>{
        const g=c.createRadialGradient(64,64,0,64,64,64)
        for(const [p,k] of [[0,'#fffddf'],[.43,'#ffeab0'],[.72,'#ff8b4f'],[.79,'#762d20'],[.95,'#ffa045'],[1,'#451a11']])g.addColorStop(p,k)
        c.fillStyle=g
        c.fillRect(0,0,s,s)
        for(let i=0;i<24;i++){
            c.beginPath()
            c.arc(64,64,58,i*PI/12,i*PI/12+.072)
            c.strokeStyle='#442019'
            c.lineWidth=7
            c.stroke()
        }
    })
    ring.colorSpace=T.SRGBColorSpace
    for(const s of [-1,1]) {
        const flame=mesh(player,fireGeometry,new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,side:T.DoubleSide,toneMapped:false}),s*1.072,-.1,8)
        const burner=mesh(player,new T.CircleGeometry(.642,36),new T.MeshBasicMaterial({map:ring,toneMapped:false}),s*1.072,-.1,7.54)
        const light=glow(0xff6a22,4,.7)
        player.add(light)
        light.position.set(s*1.072,-.1,7.77)
        const nav=glow(s>0?0x58ffd4:0xff3117,1.1)
        player.add(nav)
        nav.position.set(s*6.984,-.03,2.47)
        exhausts.push({flame,light,nav,burner})
    }
    scene.add(formation)
    for(let i=0;i<2;i++){
        const jet=bandit.clone()
        jet.scale.setScalar(i?.77:1)
        formation.add(jet)
        for(const s of [-1,1]){
            const g=new T.PlaneGeometry(1,1)
            g.setAttribute('color',new T.Float32BufferAttribute([1,1,1,0,1,1,1,0,1,1,1,.74,1,1,1,.74],4))
            const vapor=mesh(jet,g,new T.MeshBasicMaterial({map:trailTex,vertexColors:true,depthWrite:false,transparent:true,side:T.DoubleSide}),s*3.9,0,107)
            vapor.rotation.set(PI*.5,0,PI*.5,'ZXY')
            vapor.scale.set(2,210,1)
        }
    }
}
function engines(boost){
    const flicker=.88+.12*Math.sin(elapsed*99)
    const idle=mode==='air'&&['deck','approach','trapped','final','rollout','service'].includes(flight.phase)
    for(const {flame,light,nav,burner} of exhausts){
        nav.material.opacity=(elapsed%2.32<.16)?.88:.29
        if(!burner.visible){flame.visible=light.visible=false;continue}
        if(mode==='air'&&deadEngine(flight,burner.position.x>0?1:0)){
            burner.material.color.setScalar(.018)
            flame.visible=light.visible=false
            continue
        }
        burner.material.color.setScalar(idle?.073:boost?1:.72)
        flame.visible=light.visible=!idle
        flame.scale.z=flicker*(boost?6.45:1.22)*burner.scale.x
        flame.position.z=burner.position.z-.02+flame.scale.z*.5
        flame.material.opacity=(boost?.38:.12)*flicker
        light.scale.setScalar((boost?6.74:3.5)*burner.scale.x)
        light.material.opacity=(boost?1:.64)*flicker
    }
}
function particle(pt,velocity,life,size,color,smoke=false,spray=false){
    if(effects.length>=240)return
    const obj=smoke?new T.Sprite(smokeMaterial.clone()):glow(color,size)
    obj.position.copy(pt)
    obj.scale.setScalar(size)
    if(smoke){
        obj.material.rotation=Math.random()*6.283
        obj.material.color.set(color)
    }
    scene.add(obj)
    effects.push({obj,velocity,life,max:life,size,smoke,spray})
}
function beam(start,end,color,width,duration){
    const d=end.clone().sub(start)
    const b=mesh(scene,shotGeometry,new T.MeshBasicMaterial({color,depthWrite:false,transparent:true,toneMapped:false,blending:T.AdditiveBlending}))
    b.position.copy(start).lerp(end,.5)
    b.scale.set(width,width,d.length())
    b.quaternion.setFromUnitVectors(flightAxis,d.normalize())
    effects.push({obj:b,life:duration,max:duration})
}
function tickEffects(dt){
    tickBursts(dt)
    tickSmokeStreams(dt)
    for(let i=effects.length-1;i>=0;i--){
        const e=effects[i],obj=e.obj
        e.life-=dt
        if(e.life<=0){
            obj.removeFromParent()
            obj.material.dispose()
            effects.splice(i,1)
            continue
        }
        const k=e.life/e.max
        obj.material.opacity=e.smoke?Math.min(.77,k):clamp(k*2.05)
        if(e.ring){
            obj.scale.setScalar(e.ring*(1-k*k))
            obj.material.opacity=.71*k
        }
        if(e.velocity){
            obj.position.addScaledVector(e.velocity,dt)
            if(e.spray){
                obj.material.opacity*=.43
                e.velocity.y-=dt*38
                obj.scale.set(e.size*(1.27-.67*k),e.size*(.93+k*.54),1)
                if(obj.position.y<0)e.life=0
            }else if(e.smoke)obj.scale.setScalar(e.size*(1.7-k))
            else e.velocity.y-=dt*14
        }
    }
}
// Accumulate emission and opacity along each view ray through the plume.
const bursts=[],blastLight=new T.PointLight(0xff9b4b,0,265,2)
let volumeBox,noiseField,fragments
function initBursts(){
    scene.add(blastLight)
    volumeBox=new T.BoxGeometry(2,2,2)
    // Pack neighbouring Z slices into R/G for trilinear noise with one texture read.
    const n=256,data=new Uint8Array(n*n*4)
    for(let i=0;i<data.length;i+=4)data[i]=Math.random()*256
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        data[(y*n+x)*4+1]=data[4*(((y+17)%n)*n+(x+37)%n)]
    }
    noiseField=new T.DataTexture(data,n,n)
    noiseField.wrapS=noiseField.wrapT=T.RepeatWrapping
    noiseField.minFilter=noiseField.magFilter=T.LinearFilter
    noiseField.needsUpdate=true
    const points=[],tips=[]
    for(let i=0;i<88;i++){
        const v=V().randomDirection().multiplyScalar(.22+Math.random()**2*.98)
        for(const tip of [0,1]){
            points.push(v.x,v.y,v.z)
            tips.push(tip)
        }
    }
    fragments=new T.BufferGeometry()
    fragments.setAttribute('position',new T.Float32BufferAttribute(points,3))
    fragments.setAttribute('tip',new T.Float32BufferAttribute(tips,1))
}
function blast(p,kind='air',velocity=null,delay=0){
    if(bursts.length>=9){
        const i=bursts.findIndex(b=>b.kind==='impact')
        if(i<0&&kind==='impact')return
        removeBurst(Math.max(0,i))
    }
    const scale=kind==='ship'?1.46:kind==='secondary'?.94:kind==='impact'?.45:kind==='water'?.78:1
    const cloud=createBlastVolume(kind),uniforms=cloud.material.uniforms
    const embers=new T.LineSegments(fragments,new T.ShaderMaterial({
        uniforms:{age:uniforms.age,scaleFactor:{value:scale}},
        transparent:true,blending:T.AdditiveBlending,depthWrite:false,
        vertexShader:`
            uniform float age,scaleFactor;
            attribute float tip;
            varying float intensity;
            void main(){
                float spin=fract(57.73*position.z);
                float t=max(0.,age-(1.-tip)*(.011+.034*spin));
                vec3 v=position*(1.-exp(-2.6*t))*scaleFactor*82.;
                v.y+=t*10.-9.*t*t;
                intensity=(.08+.92*tip)*(1.-smoothstep(.07,.39+spin*.83,age))*min(1.,1.36*length(position));
                gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
            }`,
        fragmentShader:`
            varying float intensity;
            void main(){gl_FragColor=vec4(1.,.38+.5*intensity,.09+.32*intensity,intensity);}
        `
    }))
    embers.frustumCulled=false
    embers.rotation.y=Math.random()*PI*2
    const flare=glow(0xffad47,240*scale)
    flare.renderOrder=2
    embers.renderOrder=1.3
    scene.add(embers,flare)
    const b={cloud,embers,flare,origin:p.clone(),kind,scale,age:-delay,started:false,drift:0,
        carry:velocity?velocity.clone().multiplyScalar(.39):V(),life:({impact:2.75,water:3.1,air:8.5,secondary:6.6,ship:11})[kind]}
    bursts.push(b)
    updateBurst(b,0)
}
function updateBurst(b,dt){
    const {cloud,embers,flare,scale,origin,kind}=b
    const t=b.age+=dt
    cloud.visible=embers.visible=flare.visible=t>=0
    if(t<0)return
    if(!b.started){
        b.started=true
        const d=origin.distanceTo(camera.position)
        if(!reduced&&d<520)flight.shake=Math.max(flight.shake,.31*(1-d/520))
        const small=kind==='impact'||kind==='secondary'
        worldSound(small?'impact':'blast',origin,small?.94:1.53*scale,1.18-.25*scale+Math.random()*.12)
        if(kind==='ship'||kind==='water'){
            seaHit.set(origin.x,origin.z,0,kind==='water'?-1:1)
            splash(origin,kind==='ship'?.89:1.49)
        }
    }
    const age=risePlume(b,dt)
    embers.visible=age<1.23&&kind!=='water'
    embers.position.copy(origin).addScaledVector(b.carry,1-Math.exp(-t))
    flare.position.copy(cloud.position)
    flare.visible=t<.79
    flare.scale.setScalar(scale*(123+81*(1-Math.exp(-t*9))))
    const energy=(kind==='water'?.21:1)*(1.46*Math.exp(-age*17)+.29*Math.exp(-age*4.52))
    flare.material.opacity=energy*(reduced?.16:.84)
    if(energy*scale>blastLight.intensity/51000){
        blastLight.position.copy(cloud.position)
        blastLight.intensity=energy*51000*scale
    }
}
function removeBurst(i){
    const b=bursts.splice(i,1)[0]
    for(const part of [b.cloud,b.flare,b.embers]){
        part.removeFromParent()
        part.material.dispose()
    }
}
function tickBursts(dt){
    blastLight.intensity=0
    if(seaHit.w){
        seaHit.z+=dt
        if(seaHit.z>5)seaHit.w=0
        else if(seaHit.w>0)seaHit.w=Math.exp(-seaHit.z*1.84)
    }
    for(let i=bursts.length-1;i>=0;i--){
        const b=bursts[i]
        if(b.age+dt<b.life){updateBurst(b,dt);continue}
        removeBurst(i)
    }
}
function splash(p,size){
    if(size>=1||flight.time>=flight.nextSplash){
        worldSound('splash',p,size*1.25,1.17-size*.22)
        flight.nextSplash=flight.time+.36
    }
    if(seaHit.w<=0)seaHit.set(p.x,p.z,0,-1)
    for(let i=0;i<Math.ceil(14*size);i++){
        const a=i*2.4,s=(7+Math.random()*16)*size
        const speed=(15+Math.random()*36)*size
        const pt=V(p.x+Math.cos(a)*size*6,1,p.z+Math.sin(a)*size*6)
        particle(pt,V(Math.cos(a)*s,speed,Math.sin(a)*s),1.55+Math.random()*.8,
            (7+Math.random()*11)*size,0xe1f4ff,true,true)
    }
}
function announce(text,time=1.6){
    flight.note=text
    flight.noteTime=time
}
function setTarget(e,manual=false){
    if(e!==target){
        target=e
        flight.lock=0
    }
    if(manual)flight.holdTarget=4
}
function chooseTarget(){
    let best=null,score=-Infinity
    for(const e of enemies){
        if(!canTrack(e))continue
        const value=bearing(e)-distanceTo(e)*.00019+(e===target?.081:0)
        if(value>score){best=e;score=value}
    }
    setTarget(best)
}
function setAmmo(count){
    const mounts=usableStores()
    flight.missiles=Math.min(count,mounts.length)
    for(const store of player.getObjectByName('Ordnance').children){
        const i=mounts.indexOf(store)
        store.visible=i>=0&&i<flight.missiles
    }
}
const adversaries=new Map()
let kiteSkin
function waveStart(){
    const f=flight
    f.wave++
    f.interlude=0
    setAmmo(activeJet.ammo)
    f.reload=0
    f.hp=Math.min(f.hp+17,100)
    if(f.wave>1)radio(f.wave===2?'storm':'ace')
    f.hostileTimer=f.wave===1?10:6
    f.shotTimer=4
    f.spawnTime=f.time
    const towardsCenter=Math.atan2(-player.position.x,player.position.z-baseZ)
    const origin=!f.adventure&&deckDistance(player.position)>3300?towardsCenter:f.heading
    const lineup=[
        [[0,785,0],[-.27,1190,120],[.33,1450,-84]],
        [[-.45,1110,60],[.23,1420,-140],[1.06,1670,234],[-1.42,2170,88]],
        [[2.82,1850,385],[-.92,1430,280],[.39,1610,-157],[1.52,1820,-235],[-2.15,2110,198]]
    ][f.wave-1]
    for(let i=0;i<(f.adventure?quest()?.count||2:f.wave+2);i++){
        const [a,d,alt]=lineup[i],spec=aircraft[[0,1,5,3][(i+f.wave-1)%4]]
        if(!adversaries.has(spec))adversaries.set(spec,spec===aircraft[0]?bandit:buildJet(assets.titanium,true,spec))
        const obj=adversaries.get(spec).clone()
        const h=origin+a
        const ace=f.wave===3&&i===0
        if(ace&&f.adventure){
            kiteSkin??=obj.children[0].material.clone()
            kiteSkin.color.setHex(0x32394c)
            obj.children[0].material=kiteSkin
        }
        obj.scale.setScalar(ace?2.12:1.69)
        obj.position.copy(player.position).addScaledVector(forward(h),d)
        const {x,z}=obj.position
        obj.position.y=clamp(obj.position.y+alt+(f.wave===1?118:0),Math.max(198,terrain(x,z)+145),2980)
        const speed=110+f.wave*15+11*i
        const path=f.wave===1?h:h+(i%2?1:-1)*(ace?PI:1.87)
        const e={obj,h:path,p:0,b:0,vel:forward(path).multiplyScalar(speed),health:ace?180:100,ace,speed,seed:i*2.15+f.wave*.73}
        e.max=e.health
        Object.assign(e,{spec,systems:newSystems(),slot:i,dodge:0,evadeIn:0})
        if(f.armada&&f.wave>1&&i===1&&navy[0].health>0&&!jammed(navy[0])){
            const cv=navy[0]
            obj.position.copy(cv.obj.position).addScaledVector(forward(cv.h),94).setY(23)
            e.h=cv.h;e.p=.38;e.vel.copy(forward(e.h,e.p)).multiplyScalar(e.speed)
            e.launching=2.2
        }
        face(obj,e.h,e.p,0)
        const [w,y,l]=spec.tip
        for(const s of [-1,1])linePath(obj,V(s*w,y,l),44,1.06,.66)
        enemies.push(e)
        scene.add(obj)
    }
    chooseTarget()
    announce('Wave 0'+f.wave+'    /    '+['Intercept','Flanking attack','Ace formation'][f.wave-1],3.2)
    tone(455,694,.48,.145)
    tone(865,865,.27,.12,false,.18)
}
function strikeShip({ship,point,part},power,ram=false){
    const e=ship.enemy
    if(e&&e.health>0){
        hit(e,ram?e.health:power,point)
        if(e.sink)return
        const status=shipSystems(e,point,part,power)
        if(e.sink)return
        announce(status+'    /    '+Math.ceil(100*e.health/e.max)+'% hull',1.25)
    }else if(!e&&!ram)announce((ship.civilian?'Civilian':'Friendly')+' ship    /    Hold fire',1.2)
    if(ram){blast(point,'ship');return}
    for(let i=0;i<4;i++){
        const v=V().randomDirection().multiplyScalar(56)
        v.y=Math.abs(v.y)
        particle(point,v,.21,2.3,0xffb454)
    }
    if(power>70||flight.time>=ship.nextImpact){
        blast(point,power>70?'secondary':'impact')
        ship.nextImpact=flight.time+.52
    }
}
function hit(e,damage,point=e.obj.position,underwater=false){
    if(!enemies.includes(e)||e.dived&&!underwater)return
    e.health-=damage
    flight.hit=.16
    particle(point,V().randomDirection().multiplyScalar(9),.24,26,0xffb454)
    if(e.health>0){
        if(!e.ship)markAircraft(e,damage,point)
        if(!e.ship&&damage>70)blast(point,'impact',e.vel)
        return
    }
    blast(e.dived?point.clone().setY(1):point,e.dived?'water':e.ship?'ship':'air',e.vel)
    filmImpact(point,e,true)
    if(e.ship){
        e.sink=.001
        e.sinkY=e.obj.position.y
        for(const gun of e.guns)if(gun.visible){
            const debris=gun.clone()
            gun.getWorldPosition(debris.position)
            gun.getWorldQuaternion(debris.quaternion)
            gun.visible=false
            launchFragment(debris,V(Math.random()*42-21,31,Math.sign(gun.position.z)*24))
        }
        e.obj.getObjectByName('Wake').visible=false
        flight.sunk++
        const prize=e.type==='carrier'?2400:e.type==='sub'?1250:900
        flight.score+=prize
        announce((e.name||'Destroyer')+' sunk    +'+prize)
        if(!e.dived)for(const k of [-38,39])blast(e.obj.position.clone().addScaledVector(forward(-e.obj.rotation.y),k),'secondary',null,k<0?.31:.72)
    }else{
        breakup(e.obj,e.vel)
        clearTrails(e.obj)
        scene.remove(e.obj)
        flight.kills++
        flight.score+=e.ace?1200:450
        announce(e.ace?'Ace down    +1200':'Splash    +450')
    }
    enemies.splice(enemies.indexOf(e),1)
    if(e===target)chooseTarget()
    if(!flight.adventure&&!enemies.some(e=>!e.ship)){
        if(flight.wave===3&&enemies.length){
            if(!e.ship)radio('sea')
        }else if(flight.interlude<=0)flight.interlude=3.25
    }
}
function damage(hp,cause,point){
    if(mode!=='air'||!flight.hp)return
    const f=flight
    f.hp=Math.max(0,f.hp-hp)
    if(f.hp&&point)playerHit(hp,point)
    f.flash=.53
    f.shake=.325
    sfx('latch',.88,.67+Math.random()*.22,Math.random()-.5)
    if(hp>=20&&f.hp)sfx('impact',1.14)
    if(!f.hp){
        f.field=null
        tender.visible=false
        endFilm()
        $('transmission').hidden=true
        $('ejectBtn').hidden=true
        blast(player.position,player.position.y<11?'water':'air',ahead.clone().multiplyScalar(f.speed))
        breakup(player,ahead.clone().multiplyScalar(f.speed))
        player.visible=false
        f.outcome=cause
        phase('crash')
        view=0
        f.crashTime=0
    }
}
function inRange(e){
    return canTrack(e)&&bearing(e)>(e.ship?Math.min(.878,activeJet.cone):activeJet.cone)&&distanceTo(e)<(e.ship?4850:activeJet.reach)
}
function secondLock(){
    if(activeJet.weapon!=='Fork'||flight.missiles<2||flight.lock<1)return
    const options=enemies.filter(e=>e!==target&&inRange(e))
    options.sort((a,b)=>distanceTo(a)-distanceTo(b))
    return options.find(e=>!!e.ship===!!target.ship)||options[0]
}
function fireMissile(){
    const f=flight
    if(f.cool>0)return
    if(activeJet.weapon==='Pulse'&&f.missiles&&(!target||f.lock<1))return fireStore(null)
    if(!target||f.lock<1||!f.missiles){
        announce(f.missiles?'Keep target in the sight':activeJet.weapon+' rearming',.84)
        tone(211,141,.19,.12)
        return
    }
    if(variants[activeJet.name])return fireStore(target)
    const extra=secondLock(),salvo=activeJet.weapon==='Swarm'
    const stores=usableStores()
    for(const victim of extra?[target,extra]:[target]){
        const mount=stores[f.missiles-1].position
        const pos=mount.clone().applyQuaternion(player.quaternion).add(player.position)
        if(salvo){
            for(let i=0;i<5;i++){
                const dir=ahead.clone().addScaledVector(side,(i-2)*.19)
                dir.y+=i%2?.19:-.045
                launch(pos,dir.normalize(),victim,i*.065)
            }
        }else{
            launch(pos,ahead.clone(),victim)
        }
        launchSound(mount.x*.1,!!extra)
        setAmmo(f.missiles-1)
    }
    f.cool=activeJet.cool
    f.shake=.055+activeJet.power*.00028
}
function launch(p,dir,victim,delay=0,source=null){
    const swarm=victim&&activeJet.weapon==='Swarm',heavy=victim&&activeJet.weapon==='Hammer'
    const speed=victim?activeJet.velocity:382
    const obj=glow(!victim?0xff6034:heavy?0xff8739:swarm?0xffdf87:0xffb74d,!victim?16:swarm?5:heavy?13:8)
    obj.position.copy(p)
    obj.visible=!delay
    scene.add(obj)
    linePath(obj,V(),swarm?40:68,!victim?1.76:swarm?.48:heavy?1.4:.85,.81)
    const life=victim?(victim.ship?4850:activeJet.reach)/speed+3:9
    const power=victim?activeJet.power*(swarm&&victim.ship?1.35:1):22
    rockets.push({obj,dir,victim,source,life,speed,power,delay,decoy:false,loft:heavy?Math.min(.91,distanceTo(victim)/1800):0})
    if(victim&&!delay)followMissile(rockets.at(-1))
    return rockets.at(-1)
}
function dropFlares(){
    if(flight.flares>0)return
    flight.flares=flight.adventure&&voyage.done&1?3:5
    flight.protection=1.5
    for(const r of rockets)if(!r.victim)r.decoy=true
    for(const s of [-1,1])for(let i=0;i<11;i++){
        const v=side.clone().multiplyScalar(s*(36+Math.random()*104)).addScaledVector(ahead,54+Math.random()*89)
        v.y+=Math.random()*99-66
        particle(player.position,v,1+Math.random(),13,0xff9c42)
        particle(player.position,v.clone().multiplyScalar(1.1),1.36,3.2,0xfff3cd)
    }
    announce('Flares deployed',1.27)
    sfx('flare',.75,.98,-.6)
    sfx('flare',.75,1.12,.6,.085)
}
function removeRocket(i){
    const r=rockets[i]
    if(film.rocket===r)endFilm()
    clearTrails(r.obj)
    r.model?.removeFromParent()
    r.obj.removeFromParent()
    r.obj.material.dispose()
    rockets.splice(i,1)
}
function hullAim(e){
    return V(0,e.type==='sub'?-12:e.type==='carrier'?-4:-10,0).applyQuaternion(e.obj.quaternion).add(e.obj.position)
}
function tickRockets(dt){
    for(let i=rockets.length-1;i>=0;i--){
        const r=rockets[i],foe=!r.victim
        const p=r.obj.position,q=foe?player.position:r.victim.ship?hullAim(r.victim):r.victim.obj.position
        if(r.delay>0){
            p.addScaledVector(ahead,flight.speed*dt)
            if((r.delay-=dt)>0)continue
            r.obj.visible=true
        }
        r.life-=dt
        if(r.drone){flyDrone(r,i,dt);continue}
        if(foe&&flight.protection>0)r.decoy=true
        if(r.decoy||!foe&&(!enemies.includes(r.victim)||r.victim.dived&&r.kind!=='Tide'))r.life=Math.min(r.life,.62)
        else{
            const vector=q.clone().sub(p)
            const dist=vector.length()
            if(r.kind==='Bloom'&&dist<670){splitBloom(r,i);continue}
            if(r.kind==='Tide'&&r.victim.ship&&guideTide(r,p,q,vector,dist,dt)){
                removeRocket(i)
                continue
            }
            if(!r.victim?.ship&&dist<(foe?16:26)){
                if(foe)damage(r.power,'Hit by a missile',aircraftImpact(player,activeJet,p,r.dir))
                else {
                    const impact=aircraftImpact(r.victim.obj,r.victim.spec,p,r.dir)
                    filmImpact(impact,r.victim,false,r);hit(r.victim,r.power,impact)
                    if(r.kind==='Quake')airburst(impact,r.victim)
                }
                removeRocket(i)
                continue
            }
            if(!foe)vector.addScaledVector(r.victim.vel,dist/r.speed*.72)
            if(r.loft>0){
                vector.y=Math.max(vector.y,dist*.75)
                r.loft-=dt
            }
            vector.normalize()
            if(foe&&dist<240&&vector.dot(r.dir)<.47){
                r.decoy=true
                announce('Missile evaded',1)
            }
            if(r.victim?.ship&&dist<r.speed*.14)r.dir.copy(vector)
            else r.dir.lerp(vector,1-Math.exp(-dt*(foe?3.4:9))).normalize()
        }
        const contact=shipTrace(p,r.dir,dt*r.speed,r.source)
        if(contact){
            if(foe)blast(contact.point,'impact')
            else {filmImpact(contact.point,contact.ship.enemy,false,r);strikeShip(contact,r.power)}
            if(r.kind==='Quake'&&contact.ship.enemy)airburst(contact.point,contact.ship.enemy)
            removeRocket(i)
            continue
        }
        p.addScaledVector(r.dir,dt*r.speed)
        const floor=terrain(p.x,p.z)
        if(r.kind==='Tide'&&!r.diving&&!floor&&r.victim.ship&&p.y<6&&p.distanceTo(q)>140){
            p.y=6
            r.dir.setY(0).normalize()
        }
        if(r.model)orientStore(r)
        if(p.y<floor+3&&!(r.diving&&!floor)){
            if(!floor)splash(p,1)
            else blast(p,'impact')
            removeRocket(i)
        }else if(r.life<=0)removeRocket(i)
    }
}
function aimPoint(e){
    return e.obj.position.clone().addScaledVector(e.vel,distanceTo(e)/1050)
}
function cannon(){
    const f=flight
    f.gun=activeJet.rate
    f.heat+=activeJet.heat
    f.shake=Math.max(.025+activeJet.damage*.0015,f.shake)
    if(f.heat>=1){f.overheat=true;announce('Cannon cooling',1.3)}
    const start=player.position.clone().addScaledVector(ahead,-activeJet.muzzles[0][2])
    let contact=shipTrace(start,ahead,1410)
    let end=contact?.point||start.clone().addScaledVector(ahead,1320),victim=null
    let threshold=.9944
    for(const e of enemies) {
        if(e.dived)continue
        const p=aimPoint(e),v=p.clone().sub(start)
        if(v.length()>1410||contact&&(e.ship||v.length()>=start.distanceTo(contact.point)))continue
        const k=v.normalize().dot(ahead)
        if(k>threshold){victim=e;end=p;threshold=k}
    }
    if(victim||!contact){
        if(victim?.ship)end=hullAim(victim)
        else end.addScaledVector(V().randomDirection(),6.5)
        contact=shipTrace(start,end.clone().sub(start).normalize(),start.distanceTo(end))
        if(contact)end=contact.point
    }
    const heavy=activeJet.damage>=27
    for(const point of activeJet.muzzles){
        const muzzle=V(...point).applyQuaternion(player.quaternion).add(player.position),u=Math.random()*.42
        const tracerEnd=contact?end:muzzle.clone().lerp(end,u+.32)
        beam(muzzle.clone().lerp(end,contact ? .68 : u),tracerEnd,heavy?0xffaa43:0xffdb84,heavy?.84:.56,.092)
        particle(muzzle,V(),.055,heavy?4:2.81,0xffaa44)
    }
    if(contact)strikeShip(contact,activeJet.damage)
    else if(victim&&!victim.ship){
        const compensated=start.clone().addScaledVector(victim.vel,-distanceTo(victim)/1050)
        hit(victim,activeJet.damage,aircraftImpact(victim.obj,victim.spec,compensated,ahead))
    }
    gunSound()
}
function updateFoes(dt){
    const f=flight
    let shooter=null,best=Infinity
    for(const e of enemies){
        const pos=e.obj.position,vector=player.position.clone().sub(pos),d=vector.length()
        if(e.ship){
            if(!jammed(e)&&e.magazine&&d>550&&d<best&&d<2270){shooter=e;best=d}
            continue
        }
        if(d<540&&f.time>=f.nextPass){
            const closing=(vector.dot(e.vel)-vector.dot(ahead)*f.speed)/Math.max(1,d)
            if(closing>140&&d<closing*1.45){
                sfx('pass',.76,clamp(closing/320,.85,1.44),-vector.dot(side)/Math.max(d*.6,1))
                f.nextPass=f.time+2.5
            }
        }
        const plan=combatPlan(e,d,f.time-f.spawnTime,dt)
        const turn=clamp(angle(plan.heading-e.h)*1.7,-.72,.72)*(e.ace?1.17:1)*(e.wing||e.hydraulic?.58:1)*(e.dodge?1.41:1)
        e.b=smooth(e.b,turn*1.26,3.2,dt)
        e.h+=turn*dt
        const future=forward(e.h).multiplyScalar(650).add(pos)
        const safe=Math.max(terrain(future.x,future.z),terrain(pos.x,pos.z))+252
        const height=Math.max(safe,clamp(plan.altitude,460,3100))
        e.p=smooth(e.p,clamp((height-pos.y)*.00142,-.44,.82),2.4,dt)
        e.vel.copy(forward(e.h,e.p)).multiplyScalar(e.speed)
        pos.addScaledVector(e.vel,dt)
        pos.y=Math.max(pos.y,terrain(pos.x,pos.z)+(e.launching>0?22:93))
        face(e.obj,e.h,e.p,e.b)
        if(e.fire||e.health<62)exhaustSmoke(e,pos.clone().addScaledVector(e.vel,-.062),e.fire?4.6:3.2,false,e.fire?1:.43)
        if(e.leaking&&Math.random()<dt*11)particle(pos,V(),1.1,6,0xcbd2db,true)
        if(jammed(e))continue
        const priority=e.tactic==='Pursue'?d*.75:d
        if(d>490&&d<2360&&priority<best&&!e.dodge){shooter=e;best=priority}
        const onAxis=vector.normalize().dot(e.vel)/e.speed
        if(f.shotTimer<0&&d<905&&onAxis>.954){
            f.shotTimer=2.05
            worldSound('cannon',pos,.87,1.04)
            const aim=player.position.clone().addScaledVector(side,Math.sin(e.seed+f.time*2)*activeJet.span*.31)
            const contact=aircraftImpact(player,activeJet,pos,aim.sub(pos).normalize())
            beam(pos,contact,0xff4227,1.19,.17)
            damage(5,'Cannon fire',contact)
        }
    }
    if(shooter&&f.hostileTimer<0&&mode==='air'&&f.hp>0){
        if(f.flares<=0)radio('fire')
        f.hostileTimer=9.65-f.wave*1.45
        launch(shooter.obj.position,player.position.clone().sub(shooter.obj.position).normalize(),null,0,shooter)
        tone(350,451,.175,.27)
    }
}
function simulate(dt){
    const f=flight
    f.time+=dt
    moveFleet(dt)
    if(f.phase!=='deck')f.clock+=dt
    updateFilm(dt)
    if(f.time>=f.trafficAt){animateOperations();f.trafficAt=f.time+.032}
    wrecks(dt)
    tickEffects(dt)
    if(f.phase==='rescue'){rescueStep(dt);return}
    if(f.phase==='crash'){
        f.crashTime+=dt
        if(f.crashTime>1.84)finish(false,f.outcome)
        return
    }
    for(const key of ['noteTime','hostileTimer','shotTimer','gun','shake','cool','hit','flash','flares','protection','holdTarget','alarm'])f[key]-=dt
    if(!f.field&&f.missiles<(f.wing?usableStores().length:activeJet.ammo)&&(f.reload+=dt)>rearmTime()){f.reload=0;setAmmo(f.missiles+1)}
    const down=(...codes)=>Number(codes.some(k=>keys.has(k)))
    let turn=stick.active?stick.x:down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
    let pitch=stick.active?stick.y:down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
    const pos=player.position
    const brake=down('ControlLeft','ControlRight'),boost=!!down('ShiftLeft','ShiftRight')
    if(f.field){runwayFlight(dt,turn,pitch,brake,boost);streaks(dt);return}
    if(f.phase!=='combat'){
        deckFlight(dt,turn,pitch,brake,boost)
        if(f.phase!=='deck')streaks(dt)
        return
    }
    airframeDamage(dt)
    if(!f.hp)return
    const pilot=f.adventure&&guidance()
    if(pilot){
        turn=pilot.turn
        pitch=pilot.pitch
    }else if(!f.adventure){
        if(deckDistance(pos)>5450)f.returning=true
        if(deckDistance(pos)<4180)f.returning=false
    }
    if(!f.adventure&&f.returning){
        turn=clamp(angle(Math.atan2(-pos.x,pos.z-baseZ)-f.heading)*1.87,-1,1)
        pitch=clamp((1060-pos.y)*.001-f.pitch,-1,1)
    }
    flyJet(dt,turn,pitch,boost,brake,pilot,down('KeyE')-down('KeyQ'))
    if(shipCollision(dt*f.speed))return
    if(pos.y<=terrain(pos.x,pos.z)+7){
        damage(100,pos.y<9?'Ditched in the strait':'Terrain impact')
        return
    }
    if(f.interlude>0&&(f.interlude-=dt)<=0){
        if(f.wave===3&&!enemies.length){startRecovery();return}
        waveStart()
    }
    if(f.adventure){
        adventureStep(dt)
        if(f.phase!=='combat')return
    }else fleetBattle(dt)
    if(mode!=='air'||!f.hp)return
    updateFoes(dt)
    if(mode!=='air'||!f.hp)return
    if(f.holdTarget<=0)chooseTarget()
    const aligned=target&&inRange(target)
    const was=f.lock
    f.lock=aligned?Math.min(1,f.lock+dt*activeJet.lock*(f.adventure&&voyage.done&16?1.25:1)):0
    if(was<1&&f.lock===1)tone(1010,1120,.16,.108)
    if(down('Space')&&!f.overheat&&(!f.adventure||f.encounter||!quest())){
        if(f.gun<=0)cannon()
    }else f.heat=clamp(f.heat-dt*.493)
    if(f.heat<.19)f.overheat=false
    tickRockets(dt)
    if(rockets.some(r=>!r.victim&&!r.decoy)&&f.alarm<=0){
        f.alarm=.47
        tone(790,769,.17,.142)
    }
    streaks(dt)
}
function resetBattle(){
    radioStop()
    stopEffects()
    landmarks.visible=false
    airTraffic.visible=false
    flight.field=null
    tender.visible=false
    resetPickup()
    flight.adventure=false
    endFilm()
    resetDamage()
    resetFleet()
    keys.clear()
    stick.active=false
    for(const e of enemies)if(!e.ship)scene.remove(e.obj)
    enemies.length=0
    while(rockets.length)removeRocket(rockets.length-1)
    clearTrails()
    tickEffects(999)
    target=null
    setAmmo(activeJet.ammo)
    player.visible=true
    view=0
}
function launchMission(practice=false,adventure=false,armada=false){
    resetBattle()
    if(armada)prepareArmada()
    Object.assign(flight,{
        armada,wingOrder:0,load:1,grey:0,stall:false,sonic:false,shock:0,stallTime:0,boomCount:0,
        hp:100,fleetHP:100,wave:0,time:0,kills:0,sunk:0,score:0,heading:0,bank:0,pitch:0,
        trafficAt:0,clock:adventure&&quest()===jobs[4]?392:adventure&&quest()===story[actBreak]?5:274,
        gear:true,speed:0,boost:false,returning:false,heat:0,overheat:false,lock:0,gun:0,
        shake:0,cool:0,hit:0,flash:0,flares:0,protection:0,holdTarget:0,alarm:0,practice,
        assist:false,waveoff:0,goArounds:0,interlude:0,reload:0,combatStart:0,
        grade:'',outcome:'',noteTime:0,spawnTime:0,hostileTimer:0,shotTimer:0,nextPass:0,nextSplash:0,adventure
    })
    player.position.set(0,deckLevel,wireZ)
    face(player,0,0,0)
    ahead.set(0,0,-1)
    const [w,y,l]=activeJet.tip
    for(const s of [-1,1])linePath(player,V(s*w,y,l),49,.25,.56)
    changeMode('air')
    if(adventure)startAdventure()
    else if(practice)startRecovery(true)
    else {phase('deck');radio('deck')}
    animateOperations()
    chaseCamera(0,true)
}
function chaseCamera(dt,reset=false){
    const f=flight
    if(f.phase==='rescue'){pickupCamera();return}
    if(f.phase==='crash'){
        player.visible=false
        camera.position.addScaledVector(ahead,-dt*32).addScaledVector(side,dt*34)
        camera.position.y=Math.max(camera.position.y+dt*17,terrain(camera.position.x,camera.position.z)+8)
        camera.lookAt(player.position)
        camera.updateMatrixWorld()
        return
    }
    if(reset){
        f.zoom=59
        f.roll=0
        f.look=f.heading
        f.tilt=f.pitch
    }
    f.zoom=smooth(f.zoom,f.boost?68:59,3,dt)
    f.look=smooth(f.look,f.heading,22,dt)
    f.tilt=smooth(f.tilt,f.pitch,22,dt)
    f.roll=smooth(f.roll,f.bank*(view?.92:.23),6,dt)
    face(camera,f.look,f.tilt,f.roll)
    camera.fov=f.zoom+(A<1?9:0)
    camera.updateProjectionMatrix()
    player.visible=!view
    camera.position.copy(player.position)
    if(!view){
        const back=clamp(30*Math.pow(1.55/A,.46),28,53)*Math.max(1,activeJet.span/17.4)
        const onDeck=f.phase==='deck'?1:f.phase==='launch'?clamp(1-(f.time-f.launchStart)*.56):0
        const rear=f.phase==='trapped'?clamp(f.trapTime/3):0
        const parked=f.phase==='service'?clamp(f.field.service*.62):0
        offset.set(-12*onDeck-15*rear-12*parked,back*.201+4*onDeck+2*rear+2*parked,back).applyQuaternion(camera.quaternion)
        camera.position.add(offset)
        if(parked)camera.lookAt(player.position.clone().add(V(parked*3,1,0)))
        if(onDeck+rear>0){
            camera.rotation.y-=.323*onDeck+.45*rear
            camera.rotation.x-=.19*onDeck+.14*rear
        }
    }else{
        camera.position.addScaledVector(ahead,4.5)
        camera.position.y+=1.27
    }
    if(f.shake>0&&!reduced)camera.position.addScaledVector(V().randomDirection(),f.shake*1.35)
    camera.position.y=Math.max(camera.position.y,terrain(camera.position.x,camera.position.z)+4)
    camera.updateMatrixWorld()
}

// Targeting, damage and effects specific to the second row of the hangar.
function canTrack(e){
    return !e.dived||activeJet.weapon==='Tide'&&e.type==='sub'
}
function jammed(e){return e.jamUntil>flight.time}
const waveRing=new T.RingGeometry(.968,1,96)
function shockWave(center,radius,color,life,tilt=0){
    const obj=mesh(scene,waveRing,new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
    obj.position.copy(center)
    obj.rotation.x=PI/2+tilt
    effects.push({obj,ring:radius,life,max:life})
}
// Stop direct fire at the first solid obstruction, including allied hulls.
function directPath(origin,victim){
    const aim=victim.ship?hullAim(victim):victim.obj.position
    const vector=aim.clone().sub(origin),dist=vector.length(),dir=vector.normalize()
    const contact=shipTrace(origin,dir,dist+(victim.ship?12:0))
    const limit=contact?contact.point.distanceTo(origin):dist
    const p=V()
    for(let i=9;i<limit;i+=14){
        p.copy(origin).addScaledVector(dir,i)
        if(p.y<=terrain(p.x,p.z))return {point:p,blocked:true}
    }
    if(contact)return {point:contact.point,contact,blocked:contact.ship.enemy!==victim}
    if(victim.ship)return {point:aim,blocked:true}
    return {point:aircraftImpact(victim.obj,victim.spec,origin,dir)}
}
function fireBolt(victim){
    const start=V(0,-.73,-10.33).applyQuaternion(player.quaternion).add(player.position)
    const {point,blocked,contact}=directPath(start,victim)
    beam(start,point,0x399bff,2.5,.24)
    beam(start,point,0xe1fcff,.94,.16)
    particle(start,V(),.13,12,0xa8edff)
    shockWave(point,70,0x70ceff,.32)
    if(contact)strikeShip(contact,activeJet.power)
    else if(blocked){blast(point,'impact');announce('Shot blocked    /    Terrain',1.1)}
    else hit(victim,activeJet.power,point)
}
function firePulse(victim){
    const center=victim?victim.obj.position.clone():player.position.clone()
    const radius=1200
    let cleared=0,disabled=0
    for(let i=rockets.length-1;i>=0;i--){
        const r=rockets[i]
        if(r.victim||r.obj.position.distanceTo(center)>radius)continue
        particle(r.obj.position,V(),.35,34,0xb7e5ff)
        removeRocket(i)
        cleared++
    }
    if(victim){
        beam(player.position,center,0xb99aff,1.81,.21)
        for(const e of enemies)if(!e.dived&&e.obj.position.distanceTo(center)<=radius){
            e.jamUntil=flight.time+8
            disabled++
            if(e!==victim)beam(center,e.obj.position,0x667bff,.95,.24)
        }
        hit(victim,activeJet.power,center)
    }
    for(const t of [0,.64,-.64])shockWave(center,radius,0x698dff,.81+Math.abs(t)*.35,t)
    shockWave(center,radius*.81,0xc79aff,1.21)
    particle(center,V(),.27,48,0xc691ff)
    announce(victim?'EMP    /    '+disabled+' contacts hit    /    8 s jam':
        'Defense pulse    /    '+cleared+' missiles cleared',1.8)
}
function airburst(center,victim){
    shockWave(center,400,0xff9435,.61)
    shockWave(center,400,0xffca79,.53,.47)
    let count=0
    for(const e of [...enemies]){
        if(e===victim||e.dived)continue
        const dist=center.distanceTo(e.obj.position)
        if(dist>=400)continue
        hit(e,Math.round(104-74*dist/400))
        count++
    }
    if(count)announce('Airburst    /    '+count+' nearby hit',1.5)
}
function splitBloom(r,i){
    const p=r.obj.position.clone(),primary=r.victim
    const candidates=enemies.filter(e=>e!==primary&&!e.dived&&
        primary.obj.position.distanceTo(e.obj.position)<1200&&
        e.obj.position.clone().sub(p).normalize().dot(r.dir)>.15)
    const score=e=>e.obj.position.distanceTo(primary.obj.position)+(!!e.ship===!!primary.ship?0:1200)
    candidates.sort((a,b)=>score(a)-score(b))
    const left=V().crossVectors(V(0,1,0),r.dir).normalize()
    const short=p.distanceTo(primary.obj.position)<150
    const watching=film.rocket===r,full=watching&&film.full
    removeRocket(i)
    worldSound('bloomopen',p,.97,1)
    particle(p,V(),.15,34,0xedffb4)
    shockWave(p,42,0xbaed76,.25)
    for(const k of [0,-1,1]){
        const victim=k?candidates.shift()||primary:primary
        const dir=(victim.ship?hullAim(victim):victim.obj.position).clone().sub(p).normalize()
        if(k&&!short){dir.addScaledVector(left,k*.54);dir.y+=.21}
        const sub=launch(p,dir.normalize(),victim)
        sub.kind='Petal'
        sub.power=k?66:activeJet.power
        sub.obj.scale.setScalar(4.8)
        sub.obj.material.color.setHex(0xcfff81)
        sub.speed*=1.22
    }
    if(watching&&film.rocket)film.full=full
}
// The dive starts on the final approach, so a submarine can change depth mid-flight.
function guideTide(r,p,q,vector,dist,dt){
    const victim=r.victim,sub=victim.type==='sub'&&victim.dived
    if(dist>235){
        const ground=terrain(p.x,p.z)
        const seaLevel=ground?ground+30:8
        vector.y=(seaLevel-p.y)*clamp(dist/207,1,5)
    }else if(sub){
        r.diving=true
        if(p.y<3&&!r.wet){
            r.wet=true
            const entry=p.clone().setY(1)
            splash(entry,.63)
            worldSound('tidedive',entry,.71,.96)
        }
        if(r.wet&&Math.random()<dt*22)particle(p.clone().setY(.86),V(0,1,0),.29,4,0xbbefff)
        if(dist<Math.max(19,r.speed*dt+5)){
            const water=q.clone().setY(1)
            splash(water,1.36)
            shockWave(water,126,0x86dfff,.78)
            filmImpact(q,victim,false,r)
            hit(victim,r.power,q,true)
            return true
        }
    }
    return false
}
function orientStore(r){
    r.model.position.copy(r.obj.position)
    r.model.quaternion.setFromUnitVectors(V(0,0,-1),r.dir)
    if(r.drone)r.model.rotateZ(.29*Math.sin(r.age*2.8))
}
function fireStore(victim){
    const f=flight,kind=activeJet.weapon
    const store=usableStores()[f.missiles-1]
    if(!store)return
    launchSound(store.position.x*.093)
    if(kind==='Bolt')fireBolt(victim)
    else if(kind==='Pulse')firePulse(victim)
    else{
        const origin=store.position.clone().applyQuaternion(player.quaternion).add(player.position)
        const r=launch(origin,ahead.clone(),victim)
        r.kind=kind
        r.model=store.clone()
        r.model.visible=true
        scene.add(r.model)
        r.obj.material.color.setHex(activeJet.trim)
        r.obj.scale.setScalar(4.4)
        r.obj.material.opacity=.75
        if(kind==='Tide'&&victim.ship)r.power=182
        if(kind==='Lynx'){
            Object.assign(r,{drone:true,bursts:4,age:0,next:.39,life:17,spin:Math.sign(store.position.x)})
            r.obj.scale.setScalar(2.3)
            if(film.rocket===r)film.life=r.life
        }
        orientStore(r)
    }
    setAmmo(f.missiles-1)
    f.cool=activeJet.cool
    f.shake=kind==='Bolt'||kind==='Quake'?.19:.081
}
function flyDrone(r,index,dt){
    const p=r.obj.position
    r.age+=dt
    r.next-=dt
    if(!enemies.includes(r.victim)||r.victim.dived){
        const nearby=enemies.filter(e=>!e.dived&&e.obj.position.distanceTo(p)<2250)
        nearby.sort((a,b)=>a.obj.position.distanceToSquared(p)-b.obj.position.distanceToSquared(p))
        if(!nearby.length){removeRocket(index);return}
        r.victim=nearby[0]
    }
    const e=r.victim,dist=p.distanceTo(e.obj.position)
    const angle=r.age*1.83*r.spin
    const intercept=e.obj.position.clone().addScaledVector(e.vel,clamp(dist/530,0,1.8))
    if(dist<610)intercept.add(V(Math.cos(angle)*246,125,Math.sin(angle)*246))
    const probe=p.clone().addScaledVector(r.dir,156)
    intercept.y=Math.max(intercept.y,terrain(probe.x,probe.z)+128)
    r.dir.lerp(intercept.sub(p).normalize(),1-Math.exp(-dt*5.6)).normalize()
    const travel=(dist<490?236:r.speed)*dt
    const crash=shipTrace(p,r.dir,travel)
    if(crash||r.life<=0||p.y<terrain(p.x,p.z)+4){
        blast(crash?.point||p,'impact')
        removeRocket(index)
        return
    }
    p.addScaledVector(r.dir,travel)
    orientStore(r)
    if(dist>890||r.next>0)return
    const {point,blocked,contact}=directPath(p,e)
    if(blocked)return
    r.next=.67
    r.bursts--
    worldSound('lynxburst',p,.93,.98+Math.random()*.06)
    for(let k=-1;k<=1;k++)beam(p.clone().add(V(k*1.35,0,0)),point,0xff9046,.84,.16+Math.abs(k)*.08)
    if(contact)strikeShip(contact,r.power)
    else hit(e,r.power,point)
    if(!r.bursts)removeRocket(index)
}

// The ship group and the approach corridor share one coordinate frame throughout a sortie.
const deckLevel=22.4,glide=.061
let baseZ=5400,wireZ=5490
const fleet=new T.Group(),escorts=[],strikeGroup=[],wingmen=[],wreckage=[],splinters=new Map()
let carrier,escortGun=0,battery=0
const vessels=[],shipRay=new T.Raycaster()
// Use the full metal mesh at every viewing distance. Lights and wake are not solid.
function registerShip(model,enemy=null,civilian=false){
    const parts=civilian||enemy?.type?model.children.filter(m=>m.isMesh&&m.name!=='Wake'&&!m.isInstancedMesh):[model.getObjectByName('Hull and superstructure')]
    if(enemy){
        enemy.guns=['Bow turret','Stern turret'].map(name=>model.getObjectByName(name)).filter(Boolean)
        parts.push(...enemy.guns)
    }
    if(model===carrier)parts.push(model.getObjectByName('Flight deck'))
    for(const {geometry} of parts)geometry.computeBoundingBox()
    vessels.push({model,enemy,parts,civilian})
}
function createTaskForce(){
    carrier=buildCarrier()
    registerShip(carrier)
    fleet.add(carrier)
    fleet.position.z=baseZ
    scene.add(fleet)
    for(const [x,z,h] of [[-285,-272,.08],[382,-395,-.25],[-546,188,.21],[803,60,-.12]]){
        const ship=buildWarship()
        ship.position.set(x,0,z)
        ship.rotation.y=h
        fleet.add(ship)
        escorts.push(ship)
        registerShip(ship)
    }
    for(const [x,z,h] of [[914,3430,2.72],[-660,1910,-2.93],[2390,4550,1.99]]){
        const obj=new T.Group(),model=buildWarship(true)
        model.position.y=-16
        obj.add(model)
        obj.position.set(x,16,z)
        obj.rotation.y=h
        obj.visible=false
        scene.add(obj)
        const enemy={obj,home:obj.position.clone(),h,vel:V(),ship:true}
        strikeGroup.push(enemy)
        registerShip(model,enemy)
    }
    for(let i=0;i<2;i++){
        const jet=bandit.clone()
        jet.scale.setScalar(1.17)
        jet.visible=false
        wingmen.push(jet)
        scene.add(jet)
    }
}
function shipTrace(start,dir,distance,source){
    shipRay.set(start,dir)
    shipRay.far=distance
    let contact
    for(const ship of vessels){
        const {model,enemy,parts}=ship
        if(!model.visible||!model.parent.visible||enemy&&(enemy===source||enemy.dived))continue
        for(const part of parts)part.updateWorldMatrix(true,false)
        const first=shipRay.intersectObjects(parts,false).find(hit=>hit.object.visible)
        if(first&&first.point.y>=0){
            shipRay.far=first.distance
            contact={ship,point:first.point,part:first.object}
        }
    }
    return contact
}
function shipCollision(travel){
    const p=player.position
    if(p.y>80+travel)return false
    // ponytail: Sweep body and wing boxes aft by the distance flown. Split the wings for finer swept-tip clearance.
    const [w,y,z]=activeJet.tip
    const fuselage=new T.Box3(V(-1.16,-1.08,-activeJet.length*.56),V(1.16,1.1,travel+activeJet.length*.39))
    const stub=activeJet.span*.32
    const wings=new T.Box3(V(lostWing(flight,-1)?-stub:-w,y-.36,Math.min(-1,z-1)),V(lostWing(flight,1)?stub:w,y+.36,travel+Math.max(2,z+1)))
    const swept=fuselage.clone().union(wings),bounds=new T.Box3(),tri=new T.Triangle()
    player.updateMatrix()
    const inverse=player.matrix.clone().invert()
    for(const ship of vessels){
        const {model,parts}=ship
        if(!model.visible||!model.parent.visible||ship.enemy?.dived)continue
        for(const part of parts){
            if(!part.visible)continue
            part.updateWorldMatrix(true,false)
            const local=new T.Matrix4().multiplyMatrices(inverse,part.matrixWorld)
            const {boundingBox,attributes,index}=part.geometry
            if(!swept.intersectsBox(bounds.copy(boundingBox).applyMatrix4(local)))continue
            const pos=attributes.position,idx=index.array
            for(let i=0;i<idx.length;i+=3){
                tri.a.fromBufferAttribute(pos,idx[i]).applyMatrix4(local)
                tri.b.fromBufferAttribute(pos,idx[i+1]).applyMatrix4(local)
                tri.c.fromBufferAttribute(pos,idx[i+2]).applyMatrix4(local)
                bounds.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
                if(!swept.intersectsBox(bounds))continue
                if(!fuselage.intersectsTriangle(tri)&&!wings.intersectsTriangle(tri))continue
                const point=tri.closestPointToPoint(V(),V()).applyMatrix4(player.matrix)
                strikeShip({ship,point},0,true)
                damage(100,model===carrier?'Carrier collision':ship.civilian?'Freighter collision':'Struck a destroyer')
                return true
            }
        }
    }
    return false
}
function debris(skin){
    const geo=skin.geometry
    if(splinters.has(geo))return splinters.get(geo)
    const faces=Array.from({length:5},()=>[])
    const pos=geo.attributes.position,indices=geo.index.array
    for(let i=0;i<indices.length;i+=3){
        const j=indices[i],x=pos.getX(j),z=pos.getZ(j)
        const section=Math.abs(x)>2.13?(x<0?0:1):z<-2?2:x<0?3:4
        faces[section].push(j,indices[i+1],indices[i+2])
    }
    const pieces=faces.map(group=>{
        if(!group.length)return null
        const piece=new T.BufferGeometry()
        for(const name in geo.attributes)piece.setAttribute(name,geo.attributes[name])
        piece.setIndex(group)
        piece.computeBoundingSphere()
        const bounds=new T.Box3(),v=V()
        for(const index of group)bounds.expandByPoint(v.fromBufferAttribute(pos,index))
        const part=new T.Mesh(piece,skin.material)
        // Spin around the centre of the broken panel, keeping smoke attached to it.
        bounds.getCenter(part.position).negate()
        return part
    })
    splinters.set(geo,pieces)
    return pieces
}
function resetFleet(){
    fleet.position.z=baseZ=5400
    wireZ=baseZ+90
    while(torpedoes.length)clearTorpedo(torpedoes.length-1)
    for(const ship of vessels)ship.nextImpact=0
    for(const e of [...strikeGroup,...navy]){
        e.obj.visible=false
        e.obj.position.copy(e.home)
        e.obj.rotation.set(0,-e.h,0)
        resetWarship(e)
    }
    for(const [i,j] of wingmen.entries()){
        j.visible=false
        j.userData.burst=1.8+i
        j.userData.course=0
        j.position.set(i?360:-420,218+i*122,baseZ-475)
    }
    for(const d of wreckage)d.obj.removeFromParent()
    wreckage.length=0
    fleet.rotation.y=0
    for(const ship of escorts)ship.visible=true
    escortGun=2.2
    battery=13
}
function phase(name){
    flight.phase=name
    document.body.dataset.phase=name
    $('launchPanel').hidden=mode!=='air'||name!=='deck'
    stick.active=false
    keys.clear()
}
function launchFromDeck(){
    const f=flight
    if(mode!=='air'||f.phase!=='deck')return
    phase('launch')
    f.launchStart=f.time
    f.boost=true
    f.shake=.142
    radioStop()
    sfx('launch',.46)
    $('launchBtn').blur()
}
function catapult(dt){
    const f=flight,p=player.position,t=f.time-f.launchStart
    // A 230 m powered stroke followed by a positive-rate climb.
    f.speed=Math.min(185,Math.min(21*t,98)+Math.max(0,t-4.66)*15)
    p.z-=f.speed*dt
    if(p.z<baseZ-142){
        const climb=clamp((t-4.64)/1.35)
        f.pitch=climb*.33
        p.y+=Math.sin(f.pitch)*f.speed*dt
        if(p.y>42&&f.gear){f.gear=false;sfx('latch',.46,.88)}
    }else{
        if(t>1.1)f.shake=.045
        if(t>.55&&Math.random()<dt*24)
            particle(p.clone().add(V((Math.random()-.5)*4,-.81,8)),V(0,1,3),1.24,2.64,0xdfedf0,true)
    }
    if(t>=9.2){
        phase('combat')
        f.boost=false
        f.pitch=.22
        f.combatStart=f.time
        f.gear=false
        for(const e of f.armada?[...strikeGroup,...navy]:strikeGroup){e.obj.visible=true;enemies.push(e)}
        waveStart()
        radio('air')
    }
}
function deckDistance(p){return Math.hypot(p.x,p.z-baseZ)}
function damageCarrier(amount){
    const f=flight
    f.fleetHP=Math.max(0,f.fleetHP-amount)
    const p=V(16,26,baseZ+Math.random()*65-25)
    blast(p,'ship')
    if(!f.fleetHP){
        radio('loss')
        finish(false,'Resolute destroyed')
    }else{
        if(f.fleetHP===100-amount||f.fleetHP<=25)radio('fleet')
        announce('Resolute hit    /    '+f.fleetHP+'%',2)
    }
}
function fleetBattle(dt){
    const f=flight,t=f.time-f.combatStart
    if(f.armada)navalAttack(dt)
    if(mode!=='air')return
    let assigned
    for(const [i,j] of wingmen.entries()){
        j.visible=true
        const state=j.userData
        const threat=wingAssignment(j,i,assigned)
        if(!i)assigned=threat
        const best=threat?threat.obj.position.distanceTo(j.position):Infinity
        state.contact=threat?.obj.id??null
        const a=t*.145+i*2.45
        const q=threat?threat.obj.position.clone().addScaledVector(threat.vel,clamp(best/520,.22,1.5)):
            f.wingOrder===1?player.position.clone().addScaledVector(side,i?95:-95).addScaledVector(ahead,-96):
            V(Math.sin(a)*1110,309+i*156+96*Math.sin(a*2),baseZ-870+Math.cos(a)*1110)
        const delta=q.sub(j.position)
        const turn=clamp(angle(Math.atan2(delta.x,-delta.z)-state.course)*1.2,-.85,.85)
        state.course+=dt*turn
        const pitch=clamp(delta.y*.002,-.4,.48)
        const dir=forward(state.course,pitch)
        j.position.addScaledVector(dir,dt*(threat?195:f.wingOrder===1?clamp(f.speed+delta.length()*.12,108,338):170))
        j.position.y=Math.max(j.position.y,terrain(j.position.x,j.position.z)+107)
        face(j,state.course,pitch,turn*1.22)
        if((state.burst-=dt)<0&&threat&&best<1150&&delta.normalize().dot(dir)>.94){
            state.burst=2.7
            worldSound('cannon',j.position,.65,1.06)
            beam(j.position,threat.obj.position,0xffdca1,.8,.127)
            if(threat.health>22){
                if(threat.ship){
                    const contact=shipTrace(j.position,hullAim(threat).sub(j.position).normalize(),best+50)
                    if(contact?.ship.enemy===threat)strikeShip(contact,9)
                }else hit(threat,9,aircraftImpact(threat.obj,threat.spec,j.position,dir))
            }
        }
    }
    for(const e of strikeGroup){
        if(!e.obj.visible||e.health<=0)continue
        const pos=e.obj.position
        const theta=e.h+Math.sin(t*.07)*.08
        e.obj.rotation.y=-theta
        e.obj.rotation.z=Math.sin(t*.84+e.h)*.012+e.list
        e.vel.copy(forward(theta)).multiplyScalar(3.65*Math.cos(t*.039)*(1-e.flood))
        pos.addScaledVector(e.vel,dt)
        if(e.health<120)exhaustSmoke(e,pos,9,true)
    }
    if(f.fleetHP<62)exhaustSmoke(fleet,V(24,44,baseZ-12),16,true)
    if((battery-=dt)<=0){
        const live=strikeGroup.filter(e=>e.obj.visible&&e.health>0&&!jammed(e)&&e.guns.some(g=>g.visible))
        if(live.length){
            const mounts=live[Math.floor(Math.random()*live.length)].guns.filter(g=>g.visible)
            const from=mounts[0].getWorldPosition(V()).add(V(0,2,0))
            const pos=V(14,27,baseZ-20)
            for(let k=0;k<3;k++)beam(from.clone().add(V(k*4,0,6)),pos.clone().add(V(k*2,0,5)),0xff7427,1.8,.32)
            damageCarrier(4*mounts.length)
        }
        battery=13.7
    }
    if((escortGun-=dt)<=0){
        const escort=escorts[Math.floor(t*.59)%escorts.length],p=escort.getWorldPosition(V()).add(V(0,14,0))
        const nearest=enemies.filter(e=>!e.ship&&e.obj.position.distanceTo(p)<2140).sort((a,b)=>a.obj.position.distanceToSquared(p)-b.obj.position.distanceToSquared(p))[0]
        if(nearest){
            const q=nearest.obj.position
            for(let i=0;i<4;i++){
                const end=q.clone().addScaledVector(V().randomDirection(),i*23)
                beam(p.clone().lerp(end,.09*i),p.clone().lerp(end,.09*i+.54),0xffc278,.88,.214)
            }
            particle(p,V(),.3,32,0xff9f51)
            worldSound('heavy',p,.84,.83)
            if(nearest.health>20)hit(nearest,11)
        }
        escortGun=1.7+Math.random()
    }
}
function breakup(obj,velocity){
    for(const s of [-1,1])releasePanel(obj,s,velocity)
    for(const [i,mesh] of debris(obj.children[0]).entries()){
        if(!mesh)continue
        const part=new T.Group()
        part.add(mesh.clone())
        part.position.copy(obj.localToWorld(mesh.position.clone().negate()))
        part.scale.copy(obj.scale)
        part.quaternion.copy(obj.quaternion)
        scene.add(part)
        const fuel=i>2
        const speed=velocity.clone().multiplyScalar(.73+Math.random()*.14).addScaledVector(V().randomDirection(),Math.random()*44+15)
        wreckage.push({obj:part,velocity:speed,spin:V().randomDirection(),age:0,
            smokeTime:fuel?2.5+Math.random()*1.7:.56+Math.random()*1.11,
            soot:fuel?4.2+Math.random()*1.6:2+Math.random()*1.3,heat:fuel?1:.27+Math.random()*.41})
    }
}
function wrecks(dt){
    for(let i=wreckage.length-1;i>=0;i--){
        const d=wreckage[i],p=d.obj.position
        d.age+=dt
        d.velocity.y-=dt*22
        d.velocity.multiplyScalar(Math.exp(-dt*.19))
        d.obj.rotateOnAxis(d.spin,dt*3.6)
        p.addScaledVector(d.velocity,dt)
        if(d.age>.19&&d.age<d.smokeTime)exhaustSmoke(d,p,d.soot,false,d.heat)
        const bottom=terrain(p.x,p.z)
        if(p.y<=bottom+1||d.age>8){
            if(d.age<=8&&!bottom)splash(p,.53)
            else if(d.age<=8)for(let j=0;j<7;j++)particle(p,V(Math.random()*21-10,11+Math.random()*26,Math.random()*18-9),1,10,0x564c45,true)
            d.obj.removeFromParent()
            wreckage.splice(i,1)
        }
    }
    for(const e of flight.armada?[...strikeGroup,...navy]:strikeGroup){
        if(e.obj.visible&&e.health>0&&enemies.includes(e))updateFlooding(e,dt)
        if(!e.sink||!e.obj.visible)continue
        const t=e.sink+=dt
        e.obj.rotation.z=e.list+(e.list<0?-1:1)*Math.min(1.56,t*.115)
        e.obj.rotation.x=-t*.035
        e.obj.position.y=e.sinkY-t*t*.74
        if(t<5.7&&!e.dived)exhaustSmoke(e,e.obj.position.clone().setY(Math.max(1,e.obj.position.y+1)),11,true)
        if(t>11)e.obj.visible=false
    }
}
function startRecovery(practice=false){
    endFilm()
    while(torpedoes.length)clearTorpedo(torpedoes.length-1)
    const f=flight
    f.boost=false
    f.gear=practice
    f.assist=!practice
    f.returning=false
    f.lock=0
    f.noteTime=0
    f.interlude=0
    f.practice=practice
    while(rockets.length)removeRocket(rockets.length-1)
    setTarget(null)
    for(const j of wingmen)j.visible=false
    phase(practice?'approach':'return')
    if(practice){
        f.speed=79
        f.pitch=-Math.atan(glide)
        player.position.set(0,deckLevel+1580*glide,wireZ+1580)
        ahead.copy(forward(0,f.pitch))
        face(player,0,f.pitch,0)
    }
    radio(practice?'final':'home')
}
function recoveryControl(code){
    const f=flight
    if(f.phase!=='return'&&f.phase!=='approach')return
    if(code==='KeyH'){
        f.assist=!f.assist
        stick.active=false
        if(f.assist&&f.phase==='approach')f.gear=true
        chime()
    }
    if(code==='KeyG'){
        f.gear=!f.gear
        f.assist=false
        sfx('latch',.58,f.gear?.74:.91)
    }
}
function goAround(){
    phase('return')
    const f=flight
    f.assist=true
    f.gear=false
    f.pitch=.32
    f.waveoff=4.4
    f.goArounds++
    player.position.y=Math.max(player.position.y,31)
    announce('Wave off    /    Climbing',3.6)
    radio('waveoff')
}
function recover(dt,turn,pitch,brake,boost){
    const f=flight,p=player.position,d=p.z-wireZ
    if(f.phase==='return'&&d>1290&&Math.abs(p.x)<465&&f.waveoff<=0){
        phase('approach')
        if(!f.gear)sfx('latch',.58,.74)
        f.gear=true
        radio('final')
    }
    const final=f.phase==='approach'
    const descent=deckLevel+glide*Math.max(d,0)
    const cruise=f.waveoff>0?155:deckDistance(p)>3450?298:182
    let speed=final?79:cruise
    const q=V(0,deckLevel+glide*2090,wireZ+2090)
    f.waveoff-=dt
    if(f.assist){
        const course=final?Math.atan2(-p.x,clamp(d*.26,55,455)):Math.atan2(q.x-p.x,p.z-q.z)
        const hError=angle(course-f.heading)
        const rate=f.waveoff>0?0:clamp(hError*2.1,-.82,.82)
        f.bank=smooth(f.bank,rate*1.16,3.5,dt)
        f.heading+=rate*dt
        let aim
        if(final){
            aim=-Math.atan(glide*(f.armada?.95:1))+clamp((descent-p.y)/Math.max(94,d*.25),-.58,.38)
            speed=clamp(79+(d-890)*.073,79,162)
        }else{
            const dist=Math.hypot(q.x-p.x,q.z-p.z)
            let altitude=q.y+clamp((dist-800)*.41,0,1280)
            for(let i=1;i<=5;i++){
                const probe=forward(f.heading).multiplyScalar(i*285).add(p)
                altitude=Math.max(altitude,terrain(probe.x,probe.z)+171)
            }
            const error=altitude-p.y
            aim=clamp(Math.atan2(error,Math.max(240,dist*.32)),-.86,.92)
            if(f.waveoff>0)aim=.42
            if(p.y<terrain(p.x,p.z)+115)aim=.74
        }
        f.pitch=smooth(f.pitch,aim,final?5.4:3.6,dt)
    }else{
        const trim=final?-Math.atan(glide):0
        f.bank=smooth(f.bank,turn*(final?.38:1.14),6,dt)
        f.heading+=(f.bank*(final?.56:.95)+(Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))*.18)*dt
        f.pitch=smooth(f.pitch,trim+pitch*(final?.19:.85),3.8,dt)
        speed=boost?(final?120:310):brake?(final?59:99):speed
    }
    f.boost=!final&&speed>250
    f.speed=smooth(f.speed,speed,final?1.38:.83,dt)
    ahead.copy(forward(f.heading,f.pitch))
    p.addScaledVector(ahead,dt*f.speed)
    face(player,f.heading,f.pitch,f.bank)
    const dz=p.z-baseZ
    if(shipCollision(dt*f.speed))return
    if(Math.abs(dz)<156&&Math.abs(p.x)<36&&p.y<=deckLevel){
        const sink=-ahead.y*f.speed
        if(f.gear&&Math.abs(p.x)<12&&Math.abs(angle(f.heading))<.17&&Math.abs(f.bank)<.25&&
           f.speed>=55&&f.speed<=103&&sink<10&&dz>6&&dz<154){
            phase('trapped')
            f.trapTime=0
            f.trapSpeed=f.speed
            f.grade= Math.abs(p.x)<3&&Math.abs(dz-90)<19&&sink<6?'Three wire':'Safe recovery'
            f.shake=.16
            p.y=deckLevel
            f.heading=f.pitch=f.bank=0
            face(player,0,0,0)
            sfx('latch',1.21,.52)
            sfx('latch',.65,1.12,.12,.18)
            radio('caught')
        }else if(!f.gear)damage(100,'Gear up on touchdown')
        else if(sink>=10||f.speed>103)damage(100,'Hard landing')
        else goAround()
    }else if(final&&(dz<6||p.y<deckLevel&&dz<315))goAround()
    else if(p.y<=terrain(p.x,p.z)+4)damage(100,'Terrain impact')
    else if(!f.assist&&deckDistance(p)>9000)f.assist=true
}
function deckFlight(dt,turn,pitch,brake,boost){
    const f=flight
    if(f.phase==='deck')return
    if(f.phase==='trapped'){
        f.trapTime+=dt
        f.speed=Math.max(0,f.trapSpeed-f.trapTime*36)
        player.position.z-=f.speed*dt
        if(f.trapTime<.72)particle(player.position.clone().add(V(0,-2,5)),V(0,1,8),.75,2.48,0xfef9ed,true)
        if(f.trapTime>3.38)finish(true,f.grade)
    }else if(f.phase==='launch')catapult(dt)
    else recover(dt,turn,pitch,brake,boost)
    if(f.phase==='launch'||f.phase==='combat'){
        face(player,f.heading,f.pitch,f.bank)
        ahead.copy(forward(f.heading,f.pitch))
    }
}

const hud=document.getElementById('hud'),ctx=hud.getContext('2d')
const snow='#f0f9ff',hot='#ff8244',red='#ff5f50',green='#76ffcd',ice='#c8e9fa'
function project(p){
    const v=p.clone().applyMatrix4(camera.matrixWorldInverse)
    const behind=v.z>=0
    v.z=-Math.max(.01,Math.abs(v.z))
    v.applyMatrix4(camera.projectionMatrix)
    return {x:(v.x+1)*W/2,y:(1-v.y)*H/2,behind}
}
function trace(points,c=snow,width=1.5){
    ctx.strokeStyle=c;ctx.lineWidth=width
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    ctx.stroke()
}
function circle(x,y,r,c=snow,width=1.3,a=0,b=2*PI){
    ctx.strokeStyle=c;ctx.lineWidth=width
    ctx.beginPath()
    ctx.arc(x,y,r,a,b)
    ctx.stroke()
}
function text(str,x,y,size,c=snow,align='center',font='Bahnschrift, Arial'){
    ctx.textAlign=align
    ctx.font='600 '+size+'px '+font
    ctx.fillStyle=c
    ctx.fillText(str,x,y)
}
function plate(x,y,w,h,fill='#07192899'){
    ctx.fillStyle=fill
    ctx.fillRect(x,y,w,h)
}
function radar(x,y,r){
    ctx.save()
    ctx.translate(x,y)
    ctx.beginPath()
    ctx.arc(0,0,r,0,PI*2)
    ctx.fillStyle='#03192e91'
    ctx.fill()
    ctx.clip()
    ctx.save()
    ctx.rotate(-flight.heading)
    const scale=r/3370
    ctx.globalAlpha=.29
    ctx.drawImage(assets.coast.image,(-worldWidth*.5-player.position.x)*scale,(-worldWidth*.5-player.position.z)*scale,worldWidth*scale,worldWidth*scale)
    ctx.restore()
    circle(0,0,r-1,'#c9edffac',1.6)
    circle(0,0,r*.52,'#d3f1ff45',1)
    trace([[-r,0],[r,0]],'#bfdff454',1)
    trace([[-r*.56,-r],[0,0],[r*.56,-r]],'#c4def580',1)
    const cv=V(0,0,baseZ).sub(player.position)
    const theta=Math.atan2(cv.x,-cv.z)-flight.heading
    const length=Math.min(r-6,Math.hypot(cv.x,cv.z)*scale)
    plate(Math.sin(theta)*length-2,-Math.cos(theta)*length-5,4,11,green)
    for(const e of enemies){
        if(!canTrack(e))continue
        const d=e.obj.position.clone().sub(player.position)
        const a=Math.atan2(d.x,-d.z)-flight.heading
        const len=Math.min(r-8,Math.hypot(d.x,d.z)*scale)
        const dx=Math.sin(a)*len,dy=-Math.cos(a)*len
        if(e===target)circle(dx,dy,6.3,green)
        if(e.ship)trace([[dx-5,dy-2],[dx-3,dy+2],[dx+3,dy+2],[dx+5,dy-2],[dx-5,dy-2]],hot,1.8)
        else plate(dx-2.6,dy-2.6,5.2,5.2,red)
    }
    trace([[-5,5],[0,-6],[5,5],[0,2],[-5,5]],snow,2)
    ctx.restore()
}
function approachHUD(s,small,touch){
    const f=flight,final=f.phase==='approach',p=player.position
    const aimPoint=V(0,final?deckLevel:deckLevel+glide*2090,final?wireZ:wireZ+2090)
    const d=p.distanceTo(aimPoint)
    const q=project(aimPoint)
    const cue='#77fff5'
    if(!q.behind&&q.x>28&&q.x<W-28&&q.y>44&&q.y<H-35){
        const radius=clamp(18000/d,12,27)*s
        circle(q.x,q.y,radius,cue,1.7)
        trace([[q.x-radius-6,q.y],[q.x-4,q.y]],cue)
        trace([[q.x+radius+6,q.y],[q.x+4,q.y]],cue)
        text(Math.round(d)+' M',q.x,q.y-radius-12*s,13*s,snow)
    }else{
        const turn=angle(Math.atan2(-p.x,p.z-aimPoint.z)-f.heading)
        const dir=turn>0?1:-1,x=W/2+dir*W*.28,y=H*.36
        trace([[x-dir*11,y-10],[x,y],[x-dir*11,y+10]],cue,3)
        text(Math.round(d)+' M',x,y+24*s,14*s)
    }
    const barY=H*(small?.181:.147),barW=Math.min(W-34,376*s)
    const msg=f.noteTime>0?f.note.toUpperCase():final?'FINAL    /    '+(f.gear?'GEAR DOWN':'LOWER GEAR'):'RETURN TO RESOLUTE'
    plate(W/2-barW*.5,barY-14*s,barW,49*s,'#051a2cbf')
    text(msg,W/2,barY+1*s,14*s,final&&!f.gear?red:cue)
    const prompt=f.assist?'ASSIST ON':'MANUAL'
    text(touch?prompt:prompt+'    â€¢    H  ASSIST    /    G  GEAR',W/2,barY+21*s,12*s,snow)
    if(final){
        const delta=p.y-deckLevel-(p.z-wireZ)*glide
        const dx=W/2+clamp(-p.x*2.7,-99,99)*s,y=H*(small?.262:.239)
        trace([[W/2-101*s,y],[W/2+101*s,y]],'#c0d9dc9e',1)
        trace([[W/2,y-6*s],[W/2,y+6*s]],snow)
        trace([[dx-5,y+6],[dx,y],[dx+5,y+6]],cue,3)
        const high=delta>5,low=delta<-5
        const hint=high?'HIGH   â€¢   DESCEND':low?'LOW   â€¢   CLIMB':'ON GLIDE PATH'
        text(hint,W/2,y+22*s,13*s,high||low?hot:green)
    }
}
function paintHUD(){
    ctx.clearRect(0,0,W,H)
    const f=flight,small=W<760,s=clamp(Math.min(H/830,W/490),.74,1.5)
    const pointer=project(player.position.clone().addScaledVector(ahead,2100))
    const x=pointer.x,y=pointer.y,gap=clamp(W*.259,100,440*s)
    const pad=Math.min(W*.039,52*s),top=Math.max(28,H*.062)
    const touch=!document.getElementById('touch').hidden
    const aim=target&&project(target.obj.position)
    const tracked=f.lock>=1
    const incoming=rockets.filter(r=>!r.victim&&!r.decoy)
    const hudColor=tracked?green:snow
    ctx.save()
    ctx.textBaseline='middle'
    ctx.shadowColor='#00101a'
    ctx.shadowBlur=4
    ctx.shadowOffsetY=1
    if(f.flash>0||f.hp<25){
        const g=ctx.createRadialGradient(W/2,H/2,H*.19,W/2,H/2,Math.max(H,W)*.65)
        g.addColorStop(0,'#ff201000')
        g.addColorStop(1,'rgba(228,35,8,'+Math.max(.16,f.flash*1.66)+')')
        plate(0,0,W,H,g)
    }
    const deck=f.phase==='deck',launching=f.phase==='launch',combat=f.phase==='combat'
    const recovered=f.phase==='trapped'
    damageReadout(s,pad,top,touch)
    if(deck||launching||recovered){
        const lx=small?pad:pad+11*s
        plate(lx,top-18*s,43*s,3*s,hot)
        text(f.armada?'IRON TIDE':'CNS RESOLUTE',lx,top+3*s,18*s,snow,'left')
        text(recovered?'ARRESTED   /   '+f.grade.toUpperCase():launching?'CATAPULT  01   /   '+Math.round(f.speed*3.6)+' KM/H':'FLIGHT DECK   /   07',lx,top+27*s,13*s,ice,'left')
        if(!touch&&!small){
            text('C   '+(view?'CHASE VIEW':'COCKPIT')+'      /      ESC   PAUSE',W-pad,top+4*s,13*s,snow,'right')
        }
        if(deck&&f.armada){
            const w=Math.min(W-24,430)
            plate((W-w)/2,H*.175,w,57,'#061426cf')
            text('SINK THE FLEET   /   PROTECT RESOLUTE',W/2,H*.175+18,14,ice)
            text('1 CARRIER     3 DESTROYERS     2 SUBMARINES',W/2,H*.175+40,12,hot)
        }
        if(launching&&!view){
            const stage=f.gear?(player.position.y>26?'POSITIVE CLIMB':'CATAPULT RELEASE'):'GEAR UP'
            text(stage,W/2,H*.876,14*s,ice)
            plate(W/2-90*s,H*.9,180*s,3*s,'#071928bf')
            plate(W/2-90*s,H*.9,clamp(f.speed/170)*180*s,3*s,hot)
        }
        ctx.restore()
        return
    }
    if(!small){
        const deg=f.heading*180/PI
        for(let d=Math.round(deg/5)*5-30;d<=deg+30;d+=5){
            const p=W/2+(d-deg)*5.4*s
            const n=(d%360+360)%360
            if(Math.abs(d-deg)<4)continue
            trace([[p,top+6*s],[p,top+(d%10===0?15:11)*s]],snow)
            if(!(n%10))text(({0:'N',90:'E',180:'S',270:'W'})[n]||String(n).padStart(3,'0'),p,top-6*s,12*s,ice)
        }
        plate(W/2-23*s,top-15*s,46*s,28*s)
        text(String((Math.round(deg)%360+360)%360).padStart(3,'0'),W/2,top,18*s,snow)
        trace([[W/2-6*s,top+20*s],[W/2,top+14*s],[W/2+6*s,top+20*s]],hot,2)
    }
    if(!f.adventure||!combat){
        const line1=f.practice?'LANDING PRACTICE':f.adventure?actName(voyage.chapter).toUpperCase():f.armada?'FLEET   /   IRON TIDE':small?'BREAKWATER':'OPERATION   /   BREAKWATER'
        text(line1,pad,top-3*s,14*s,snow,'left')
        const left=(f.armada?6:3)-f.sunk
        const phaseText=combat?'0'+f.wave+' / 03     '+(enemies.length-left)+' AIR    '+left+' SEA':'CNS RESOLUTE'
        text(phaseText,pad,top+21*s,13*s,ice,'left')
        if(combat)text('CARRIER    '+f.fleetHP+'%',pad,top+42*s,13*s,f.fleetHP<35?red:snow,'left')
        if(combat&&!small)text((touch?'':'Z    /    ')+orders[f.wingOrder].toUpperCase(),pad,top+60*s,12*s,ice,'left')
        plate(pad,top-20*s,35*s,3*s,hot)
    }
    const end=W-pad-(touch?53:0)
    loadHUD(s,top,end,small)
    text('HULL    '+Math.ceil(f.hp)+'%',end,top-3*s,15*s,snow,'right')
    for(let i=0;i<10;i++)plate(end-(10-i)*13*s,top+12*s,10*s,6*s,i>=Math.ceil(f.hp/10)?'#1523327a':f.hp<32?red:snow)
    if(!small)text(timeLabel()+'     /     '+String(f.score).padStart(6,'0')+'   PTS',end,top+39*s,12*s,ice,'right')
    for(const sign of [-1,1]){
        const altitude=sign===1,n=altitude?player.position.y:f.speed*3.6
        const cx=W/2+gap*sign
        const conflict=enemies.some(e=>{const p=project(e.obj.position);return !p.behind&&p.x>0&&p.x<W&&Math.abs(p.x-cx-sign*39*s)<84*s&&Math.abs(p.y-H/2)<77*s})
        const cy=H/2+(conflict?-Math.min(H*.19,128*s):0)
        const left=cx+sign*39*s
        plate(left-34*s,cy-14*s,68*s,28*s)
        text(Math.round(n),left,cy+1*s,21*s,snow)
        text(altitude?'ALT  M':f.boost?'AB  KM/H':'KM/H',left,cy-26*s,12*s,!altitude&&f.boost?hot:snow)
        trace([[cx+sign*5*s,cy-15*s],[cx,cy],[cx+sign*5*s,cy+15*s]],ice)
        for(let i=-8;i<=8;i++){
            const yy=cy+(i+n/20%1)*s*12
            if(Math.abs(yy-cy)<20*s)continue
            trace([[cx,yy],[cx+sign*(i%4===0?13:6)*s,yy]],'#e1f8fcbb',1.25)
        }
    }
    if(!combat){
        approachHUD(s,small,touch)
        ctx.restore()
        return
    }
    if(!view&&!touch){
        radar(pad+75*s,H-pad-70*s,72*s)
        if(!small)text('3.4 KM',pad+75*s,H-pad+17*s,11*s,ice)
    }
    const compactStores=touch&&H<510
    const right=compactStores?W*.5+153:W-pad,bottom=compactStores?H-27:touch?H*.93-166:H-pad
    const bar=151*s
    if(!view){
    plate(right-bar,bottom-5*s,bar,4*s,'#000b1f99')
    plate(right-bar,bottom-5*s,bar*(1-clamp(f.heat)),4*s,f.overheat?red:ice)
    text(activeJet.gun.match(/[\d.]+/)[0]+' MM   /   '+(f.overheat?'HOT':Math.round(100-clamp(f.heat)*100)+'%'),right,bottom-21*s,14*s,f.overheat?red:snow,'right')
    text('FLARES   '+(f.flares<=0?'READY':Math.ceil(f.flares)+' S'),right,bottom-46*s,14*s,f.flares<=0?ice:hot,'right')
    text(activeJet.weapon.toUpperCase()+'   0'+f.missiles,right,bottom-78*s,20*s,f.cool>0?hot:snow,'right')
    if(f.reload>0)plate(right-bar,bottom-63*s,bar*f.reload/rearmTime(),2*s,hot)
    }
    const extra=secondLock()
    for(const e of enemies) {
        if(!canTrack(e))continue
        const p=project(e.obj.position),sel=e===target||e===extra
        if(p.behind||p.x<14||p.y<14||p.x>W-14||p.y>H-14||!sel&&view&&p.y>H*.67)continue
        const dist=distanceTo(e)
        const r=(sel?19:10)*s+clamp(5300/dist,0,29)*s
        const color=sel&&tracked?green:e.dived?ice:e.ship?hot:red
        ctx.save()
        ctx.translate(p.x,p.y)
        if(e.ship)trace([[-r,-r*.69],[r,-r*.69],[r,r*.69],[-r,r*.69],[-r,-r*.69]],color,sel?2.15:1.55)
        else trace([[0,-r],[r,0],[0,r],[-r,0],[0,-r]],color,sel?2.15:1.55)
        if(sel||e.ace){
            plate(-34*s,-r-23*s,68*s,17*s,'#071928b8')
            text(e===extra?'LOCK 2':e.dived?'SONAR':e.type==='sub'?'SUB':e.type==='carrier'?'CARRIER':tracked&&sel?'LOCK':e.ship?'SHIP':e.ace?(f.adventure?'KITE':'ACE'):'BANDIT',0,-r-14*s,13*s,color)
            if(f.lock>0&&f.lock<1)circle(0,0,r+4,green,2.6,-PI/2,PI*(f.lock*2-.5))
        }
        // Move target details above a low contact so weapon counters stay legible.
        const overStores=!view&&p.x>right-bar-44*s&&p.x<right+44*s&&p.y+r+47*s>bottom-96*s&&p.y-r<bottom+9*s
        const above=overStores||p.y+r+46*s>H
        const statusY=above?-r-(sel||e.ace?37:15)*s:r+38*s
        if(!above&&(sel||!e.ship||p.y<H*.68))text(Math.round(dist)+' M',0,r+14*s,(sel?14:12)*s,snow)
        if(!above&&e.health<e.max)plate(-18*s,r+24*s,e.health/e.max*36*s,2,red)
        if(jammed(e))text('JAM '+Math.ceil(e.jamUntil-f.time)+' S',0,statusY,12*s,ice)
        else if(sel&&e.ship){
            const mounts=e.guns.filter(g=>g.visible)
            const readout=e.dived?'SUBMERGED':e.breach?'FLOOD '+Math.floor(e.flood*100)+'%':e.type==='sub'?'SURFACED':e.type==='carrier'?Math.ceil(100*e.health/e.max)+'% HULL':!e.magazine?'LAUNCHER OUT':mounts.length<2?'GUNS '+mounts.length+'/2':''
            if(readout)text(readout,0,statusY,12*s,e.dived?ice:hot)
            if(dist<850&&!small)for(const gun of mounts){
                const point=project(gun.getWorldPosition(V()).add(V(0,2,0)))
                if(point.behind)continue
                const u=point.x-p.x,v=point.y-p.y
                circle(u,v,clamp(1950/dist,3.5,8),'#ffcf86',1.4)
            }
        }
        ctx.restore()
        if(sel&&!e.ship&&dist<1410){
            const lead=project(aimPoint(e))
            circle(lead.x,lead.y,5.9*s,hudColor)
            if(Math.hypot(lead.x-p.x,lead.y-p.y)>r+12)
                trace([[p.x,p.y],[lead.x,lead.y]],'#ffffff80',1)
        }
    }
    if(aim&&(aim.behind||aim.x<14||aim.y<14||aim.x>W-14||aim.y>H-14)){
        let dx=aim.x-W/2,dy=aim.y-H/2
        if(aim.behind&&Math.abs(dx)<.7*Math.abs(dy))dx=dx<0?-Math.abs(dy):Math.abs(dy)
        const a=Math.atan2(dy,dx)
        const k=Math.min(W*.332/(Math.abs(Math.cos(a))+.001),H*.29/(Math.abs(Math.sin(a))+.001))
        const px=W/2+k*Math.cos(a),py=H/2+k*Math.sin(a)
        ctx.save()
        ctx.translate(px,py);ctx.rotate(a)
        trace([[-9,-9],[7,0],[-9,9]],red,3)
        ctx.restore()
        text(Math.round(distanceTo(target))+' M',px,py+25*s,14*s)
    }
    const rr=21*s
    for(let i=0;i<4;i++){
        const a=PI/2*i
        circle(x,y,rr,hudColor,1.57,a+.18,a+PI/2-.18)
        trace([[x+Math.cos(a)*rr*.72,y+Math.sin(a)*rr*.72],[x+Math.cos(a)*rr*1.32,y+Math.sin(a)*rr*1.32]],hudColor,1.6)
        if(f.hit>0) {
            const b=a+PI*.25
            trace([[x+Math.cos(b)*rr*.36,y+Math.sin(b)*rr*.36],[x+Math.cos(b)*rr*.87,y+Math.sin(b)*rr*.87]],hot,2.8)
        }
    }
    plate(x-1.4,y-1.4,2.8,2.8,snow)
    if(stick.active&&!touch)circle(stick.px,stick.py,6,'#ffffffbf',1.5)
    const look=player.position.clone().addScaledVector(ahead,f.speed*2.4)
    const floor=player.position.y-terrain(player.position.x,player.position.z)
    let warning=''
    if(f.stall)warning='STALL   /   NOSE DOWN'
    else if(floor<97||look.y<terrain(look.x,look.z)+74)warning='PULL UP'
    else if(incoming.length)warning=f.flares<=0?(touch?'MISSILE   /   FLARES':'MISSILE   /   X   FLARES'):'MISSILE   /   EVADE'
    else if(f.load>7.4)warning='HIGH G   /   EASE TURN'
    else if(f.returning)warning=f.adventure?'TURNING BACK TO ISLANDS':'RETURNING TO COMBAT AREA'
    else if(player.position.y>3470)warning='ALTITUDE LIMIT'
    const sonar=f.armada&&!target&&enemies.length?'SUB SURFACES IN '+Math.min(...enemies.map(e=>e.surfaceIn||32))+' S':''
    const note=warning||(f.noteTime>0?f.note:torpedoes.length&&f.wingOrder!==1?'TORPEDO   /   '+(touch?'ORDERS':'Z')+'   COVER':sonar|| (f.interlude>0?(f.wave===3?'SECTOR CLEAR':'REARMING'):f.kills===12?'SINK THE FLEET':f.hp<25?'HULL CRITICAL':''))
    if(note){
        const w=(note.length*8.6+51)*s
        const y=H*(small?.218:.174)
        plate(W/2-w/2,y-15*s,w,31*s,warning?'#ba2d1ded':'#061425a8')
        text(note.toUpperCase(),W/2,y+1,15*s,warning?snow:'#ffb67d')
    }
    if(f.adventure)adventureHUD(s,pad,top,touch,small)
    else if(f.time-f.combatStart<14&&!touch&&!small&&!view){
        const help=f.time-f.combatStart<7?'MOUSE / WASD    STEER        SPACE    GUN        F    '+activeJet.weapon.toUpperCase():'SHIFT    BOOST       X    FLARES       C    CAMERA       ESC    PAUSE'
        plate(W/2-208*s,H-62*s,416*s,30*s,'#0413218f')
        text(help,W/2,H-46*s,12*s,snow)
    }
    ctx.restore()
}

// Adventure routes use the same east / up / south metres as the flight model.
const story=[
    {name:'Silent beacon',icon:'radio',cue:'beacon',type:'scan',path:[V(-1828,540,-334)],
        scene:'Three pilots vanished over Kestrel at 04:16. The tower logged a safe landing for all three. From the deck of Resolute, you can see their empty parking spots.',
        brief:'Fly to the relay on Kestrel Island. Press Space in the gold zone to scan the last transmission.',
        calls:[['Commander Vale','Vanguard Seven, Echo missed their check-in. Find out who cleared them to land.'],['Tower','One signal left on the ridge. Get close and scan the relay.']],
        reward:'Flight recorder Â· Last known route'},
    {name:'Through the eye',icon:'wind',cue:'trace',type:'gate',path:[V(-5200,1220,-6840),V(-8700,870,-10200),V(-9250,810,-15200)],
        scene:'The landing call is a recording from yesterday. Three radar returns lead north into a storm. Someone wants the search called off.',
        brief:'Trace the radar returns by flying through three gold gates in order over North Pass.',
        calls:[['Tower','The same cough, the same static. Somebody played yesterdayâ€™s landing call.'],['Commander Vale','I marked three radar returns in the storm. Follow them north.']],
        reward:'Three signal gates Â· North Pass'},
    {name:'A voice on the ice',icon:'medic',cue:'raft',type:'drop',path:[V(-5100,360,-19600)],
        scene:'A hand radio breaks through the storm. Inez, Echo Three, is drifting off the ice shelf. She has a flare, a dying battery and a warning.',
        brief:'Find the orange smoke off Frostfall. Descend below 850 m and drop a survival kit with Space.',
        calls:[['Inez  /  Echo Three','I see your lights! My raft is south of the ice. Iâ€™ve got one flare left.'],['Inez  /  Echo Three','The beacon sent us straight into an ambush. My wingmen broke east.']],
        reward:'Survival kit Â· Frostfall'},
    {name:'Cold pursuit',icon:'combat',cue:'saved',type:'air',path:[V(5200,910,-17100)],
        scene:'The rescue crew has Inezâ€™s position. Her two wingmen have burned through their ammunition, and a pair of fighters is closing over Mirror Sound.',
        brief:'Intercept both pursuers. Fire on a green lock and use flares to evade incoming missiles.',
        calls:[['Inez  /  Echo Three','Kit received. Go get the others, Seven. Iâ€™ll wait here for the rescue crew.'],['Echo Lead','Two on our tail. Weâ€™re out of rounds. Can you shake them?']],
        reward:'Rescue both wingmen Â· Mirror Sound'},
    {name:'Blockade',icon:'deckMark',cue:'escort',type:'sea',path:[V(17680,610,-8950)],
        scene:'Echo rejoins your formation. The rescue crew has picked up Inez, but a destroyer stands between their boat and the only port still open.',
        brief:'Sink the destroyer in Lantern Strait. Keep the ship in sight until your lock turns green.',
        calls:[['Echo Lead','Weâ€™re on your wing. Inez is aboard the rescue boat.'],['Commander Vale','The boat needs a clear run through Lantern Strait. Take out that destroyer.']],
        reward:'Open the passage Â· Lantern Strait'},
    {name:'Bring them home',icon:'plane',cue:'returning',type:'home',path:[V(0,590,baseZ)],
        scene:'The rescue boat clears the strait. Echo is low on fuel. The carrier broadcasts a new approach code, but you know better than to trust a recording.',
        brief:'Lead Echo back to CNS Resolute. Landing assist takes over near the carrier. Stay on approach until you catch the wire.',
        calls:[['Echo Lead','How do we know thatâ€™s our carrier calling?'],['Commander Vale','Seven, you still owe me a coffee. Try putting that on a recording. Bring them home.']],
        reward:'Unlock Â· Aurora airframe finish'},
    {name:'Ghost signal',icon:'radio',type:'scan',path:[V(14200,540,1500),V(17400,510,-2750)],
        scene:'At dawn, Echo Three calls for help again. Inez is safe at the hospital, watching a rescue plane taxi outside. Its pilots are following the same false beacon.',
        brief:'Scan both flashing buoys in Lantern Strait with Space. Their signals will reveal the rescue planeâ€™s true position.',
        calls:[['Inez  /  Echo Three','Thatâ€™s my voice on the emergency channel. I never sent that call.'],['Tower','Rescue flight Lark is following it. Scan both buoys so we can triangulate her.']],
        reward:'Two signal fixes Â· Lantern Strait'},
    {name:'Blind approach',icon:'plane',type:'escort',path:[V(18600,980,-8100)],
        scene:'Lark has been circling over the strait with six patients on board. The crew can see your navigation lights, but their radios are jammed.',
        brief:'Join the white rescue plane. Stay within 650 m for 12 seconds to pass a safe route over the short-range link.',
        calls:[['Tower','Contact! White twin-prop ahead. Lark can only receive you at close range.'],['Inez  /  Echo Three','Hold formation until the route transfers. Give them a light to follow.']],
        reward:'Transfer the route Â· 12 seconds in formation'},
    {name:'Black Kite',icon:'combat',type:'air',wave:3,count:3,path:[V(19300,1250,3200)],
        scene:'The interference follows a fighter with black wings. The pilot calls himself Kite. He has been using stolen distress calls to draw rescue crews into open water.',
        brief:'Defeat Kite and his two escorts over Beacon Bay. Watch your missile warning and use flares.',
        calls:[['Lark','Route received. The jamming gets louder every time that black jet passes.'],['Kite','Vanguard Seven. How many times will you answer the same cry for help?']],
        reward:'Silence the jammer Â· Ace and two escorts'},
    {name:'First light',icon:'deckMark',type:'home',path:[V(0,590,baseZ)],
        scene:'For the first time in hours the emergency frequency is quiet. Lark is on final approach at the hospital. One last landing will bring everyone home.',
        brief:'Return to CNS Resolute and catch the wire. Landing assist engages when you reach the carrier.',
        calls:[['Lark','All six patients are on the ground. We kept your lights in sight the whole way.'],['Inez  /  Echo Three','I heard what Kite asked you. Tell him we answer every time.']],
        reward:'Unlock Â· Ember airframe finish'}
]
const actBreak=6
const actName=i=>i<actBreak?'The lost wing':'False dawn'
const numberTag=n=>String(n).padStart(2,'0')
const jobs=[
    {name:'Into the ash',icon:'volcano',cue:'volcano',type:'scan',path:[V(-22400,1840,1340)],
        brief:'A volcano on Cinder Isle has started venting. Scan the plume above the crater with Space to help the fleet chart a safe approach.',
        reward:'Upgrade Â· Flares recharge in 3 seconds'},
    {name:'Wind runner',icon:'wind',cue:'wind',type:'gate',path:[V(-5800,375,20050),V(-2200,310,19300),V(2740,285,21000)],
        brief:'Test the new engine tune over the Sunward Keys. Fly through three low gates between the offshore turbines.',
        reward:'Upgrade Â· 20% faster afterburner'},
    {name:'Lifeline',icon:'medic',cue:'medic',type:'drop',path:[V(19550,380,12200)],
        brief:'The offshore station lost its supply boat. Cross the helipad below 850 m and drop the medical crate with Space.',
        reward:'Upgrade Â· Hull repairs between battles'},
    {name:'Island post',icon:'plane',type:'escort',path:[V(-18500,1140,9500)],
        brief:'A mail plane carrying spare guidance chips lost its navigation instruments. Stay within 650 m for 12 seconds to send it a new route.',
        calls:[['Post Six','Iâ€™ve been past this headland three times. Can I borrow your flight plan?']],
        reward:'Upgrade Â· Guided weapons rearm in 6 seconds'},
    {name:'Night watch',icon:'combat',type:'air',wave:2,count:3,path:[V(-17200,1150,-8200)],
        brief:'Three raiders are hunting the night ferry west of North Pass. Find the patrol and clear the crossing before the ferry sails.',
        calls:[['Harbor master','Three raiders over the ferry lane. Weâ€™re holding everyone at the pier.']],
        reward:'Upgrade Â· 25% faster weapon locks'}
]
const freeFlight=jobs.length+1
const rearmTime=()=>flight.adventure&&(voyage.done&8)?6:8.5
const saveKey='afterburn-lost-wing-v1',limit=27000
const voyage={chapter:0,done:0,track:0,legs:Array(freeFlight).fill(0),location:null,aurora:false,ember:false,guided:true}
let durable=true,waypoint=null,chartFrom='home',selected=0,plotted=null,plannedGuide=true
function validLocation(p){
    return Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&Math.abs(p[0])<=limit&&Math.abs(p[2])<=limit&&p[1]>=0&&p[1]<=3900
}
function loadAdventure(){
    try{
        const v=JSON.parse(localStorage.getItem(saveKey))
        if(v&&[v.chapter,v.done,v.track].every(Number.isInteger)&&v.chapter>=0&&v.chapter<=story.length&&
          Array.isArray(v.legs)&&[4,freeFlight].includes(v.legs.length)&&v.done>=0&&v.done<2**(v.legs.length-1)&&v.track>=0&&v.track<=v.legs.length){
            voyage.chapter=v.chapter
            voyage.done=v.done
            voyage.aurora=v.aurora===true||v.chapter>=actBreak
            voyage.ember=v.ember===true||v.chapter===story.length
            voyage.guided=v.guided!==false
            // In the original saves, free flight followed the three side quests at slot 4.
            voyage.track=v.track===v.legs.length||finished(v.track)?freeFlight:v.track
            voyage.legs=voyage.legs.map((_,i)=>Number.isInteger(v.legs[i])&&v.legs[i]>0&&v.legs[i]<route(i)?.path.length?v.legs[i]:0)
            if(validLocation(v.location))voyage.location=v.location
            if(validLocation(v.waypoint))waypoint=V(...v.waypoint)
        }
    }catch{durable=false}
    $('aurora').hidden=!voyage.aurora
    $('ember').hidden=!voyage.ember
}
function saveAdventure(){
    try{
        localStorage.setItem(saveKey,JSON.stringify({...voyage,waypoint:waypoint?.toArray()}))
        durable=true
    }catch{durable=false}
}
function checkpoint(){
    if(!flight.adventure||flight.phase!=='combat'||!flight.hp)return
    const p=player.position
    if(Math.abs(p.x)<limit-400&&Math.abs(p.z)<limit-400)voyage.location=p.toArray()
    saveAdventure()
}
function route(i){
    return i===0?story[voyage.chapter]:jobs[i-1]
}
function finished(i){
    return i===0?voyage.chapter>=story.length:i<freeFlight&&!!(voyage.done&(1<<(i-1)))
}
function quest(){return route(voyage.track)}
function destination(i=voyage.track){
    if(i===freeFlight)return waypoint
    if(i===voyage.track&&route(i)?.type==='escort'&&flight.adventure&&transport?.visible)return transport.position
    return route(i)?.path[voyage.legs[i]]
}
function range(p,q=player.position){return Math.hypot(q.x-p.x,q.z-p.z)}
function km(n){return (n*.001).toFixed(1)+' km'}
function icon(id){return '<svg aria-hidden="true"><use href="#'+id+'"/></svg>'}
let storyPage=0,chartFromStory=false
function instructions(q){
    return touchScreen?q.brief.replace('Press Space','Tap Scan').replace('with Space','with the '+(q.type==='scan'?'Scan':'Drop')+' button'):q.brief
}
function openStory(){
    if(mode==='won')resetBattle()
    changeMode('campaign')
    $('campaignPanel').scrollTop=0
    $('firstAct').replaceChildren()
    $('secondAct').replaceChildren()
    story.forEach((q,i)=>{
        const b=document.createElement('button'),done=i<voyage.chapter,locked=i>voyage.chapter
        b.disabled=locked
        b.title=q.name+(locked?' (locked)':done?' (completed)':'')
        b.setAttribute('aria-label','Chapter '+(i+1)+' Â· '+b.title)
        b.innerHTML=numberTag(i+1)+(locked?icon('locked'):done?icon('done'):icon('plane'))
        if(done)b.className='cleared'
        b.onclick=()=>{chime();showChapter(i)}
        $(i<actBreak?'firstAct':'secondAct').append(b)
    })
    showChapter(Math.min(voyage.chapter,story.length-1))
    $('launchStory').focus({preventScroll:true})
}
function showChapter(i){
    storyPage=i
    const q=story[i],done=finished(0),review=i<voyage.chapter
    $('episode').textContent=actName(i)+'  /  '+numberTag(i+1)+' of '+story.length
    $('missionName').textContent=q.name
    $('missionStory').textContent=q.scene
    $('missionIcon').innerHTML=icon(q.icon)
    $('orderLabel').textContent=review?'Completed':q.reward
    $('missionOrder').textContent=review?(done?'All ten missions complete. Replay both acts and keep your upgrades and finishes.':q.reward):instructions(q)
    $('launchStory').firstChild.textContent=done?'Replay story':review?'Current chapter':i===actBreak?'Fly Act II':i||voyage.location?'Continue story':'Begin story'
    for(const [j,b] of document.querySelectorAll('#chapters button').entries())b.setAttribute('aria-pressed',i===j)
}
function launchStory(){
    if(storyPage!==voyage.chapter&&!finished(0)){showChapter(voyage.chapter);return}
    chartFrom='home'
    selected=0
    plannedGuide=voyage.guided
    depart()
}
function storyScene(t){
    const mobile=A<=1.1,q=story[storyPage],point=q.path[0]
    const drift=Math.sin(t*.28),high=Math.max(point.y+240,terrain(point.x,point.z)+560)
    camera.position.set(point.x,high,point.z+930+drift*85)
    camera.rotation.set(-.165,0,0,'YXZ')
    camera.fov=43
    camera.updateProjectionMatrix()
    const compact=H<661||W<1001
    const z=Math.max(activeJet.span,activeJet.length)*(mobile?Math.max(1.78/A,2.7):(compact?3.28:2.72)/Math.min(A,2.2))
    player.position.set(mobile?0:z*A*(compact?.224:.184),z*(mobile?.193:.017),-z).applyQuaternion(camera.quaternion).add(camera.position)
    player.rotation.set(.055+.018*drift,-.96+.087*drift,-.41+.09*Math.sin(t*.37),'YXZ')
    fleet.visible=q.type==='home'
    fleet.rotation.y=0
    formation.visible=true
    for(const [i,j] of formation.children.entries()){
        const d=i?257:179
        j.position.set(d*(mobile?(i?.15:.048):A*(i?.205:.123)),d*((mobile?.27:.189)+.019*drift+i*.03),-d).applyQuaternion(camera.quaternion).add(camera.position)
        j.rotation.set(.06,-.82,-.32+.03*drift,'YXZ')
    }
}
function chartOrigin(){
    return chartFrom!=='home'?player.position:voyage.location?V(...voyage.location):V(0,820,baseZ)
}
function openChart(){
    chartFromStory=mode==='campaign'
    chartFrom=chartFromStory?'home':mode
    if(chartFrom!=='home')checkpoint()
    radioStop()
    selected=chartFromStory?0:voyage.track
    plannedGuide=chartFrom==='home'||!destination()?voyage.guided:flight.guide
    plotted=waypoint
    changeMode('chart')
    $('chart').scrollTop=$('brief').scrollTop=0
    refreshChart()
    $('depart').focus({preventScroll:true})
}
function closeChart(){
    if(chartFromStory){openStory();return}
    changeMode(chartFrom)
    if(mode==='home')$('adventure').focus({preventScroll:true})
}
function chooseRoute(i){
    selected=i
    if(i===freeFlight)plotted=null
    chime()
    refreshChart()
    if($('chart').scrollHeight>innerHeight||$('brief').scrollHeight>$('brief').clientHeight)$('details').scrollIntoView({block:'center'})
}
$('guideToggle').onclick=()=>{
    plannedGuide=!plannedGuide
    chime()
    refreshChart()
}
function refreshChart(){
    const done=voyage.chapter===story.length,inFlight=chartFrom!=='home'
    const origin=chartOrigin(),replay=done&&!selected
    $('chapter').textContent=done?'Completed':numberTag(voyage.chapter+1)+' / '+story.length
    $('mapAct').innerHTML=voyage.chapter<actBreak?'The lost <span>wing</span>':'False <span>dawn</span>'
    $('sideCount').textContent=jobs.filter((_,i)=>finished(i+1)).length+' / '+jobs.length
    $('progress').innerHTML=story.map((_,i)=>'<i class="'+(i<voyage.chapter?'filled':i===voyage.chapter?'mission':'')+'"></i>').join('')
    for(const id of ['story','jobs','explore','pins'])$(id).replaceChildren()
    const q=replay?story[0]:route(selected)
    const dest=i=>i===freeFlight?plotted:i===0&&done?story[0].path[0]:destination(i)
    for(let i=0;i<=freeFlight;i++){
        const task=route(i),p=dest(i),picked=i===selected,complete=finished(i)
        const name=i===0&&done?'Replay story':i===freeFlight?(plotted?'Waypoint':'Free flight'):task.name
        const symbol=complete?'done':task?.icon||'compass'
        const b=document.createElement('button')
        b.className='route'+(complete?' complete':'')
        b.setAttribute('aria-pressed',picked)
        const state=i&&complete?'Done':p?km(range(p,origin)):'Explore'
        b.innerHTML=icon(symbol)+name+'<small>'+state+'</small>'
        b.onclick=()=>{chooseRoute(i);document.querySelectorAll('.route')[i].focus({preventScroll:true})}
        $(i===0?'story':i===freeFlight?'explore':'jobs').append(b)
        if(!p||i===freeFlight&&baseAt(p))continue
        const pin=document.createElement('button')
        pin.className='pin'+(complete?' complete':'')
        pin.setAttribute('aria-pressed',picked)
        pin.setAttribute('aria-label',name)
        pin.title=name
        pin.style.left=(50+100*p.x/worldWidth)+'%'
        pin.style.top=(50+100*p.z/worldWidth)+'%'
        pin.innerHTML=icon(symbol)
        pin.onclick=()=>chooseRoute(i)
        $('pins').append(pin)
    }
    fieldPins()
    const base=selected===freeFlight&&baseAt(plotted)
    $('landHere').hidden=!base
    const revisit=selected>0&&finished(selected)
    const description=replay?'Replay both acts from the carrier. Your completed side quests, upgrades and finishes stay unlocked.':
        revisit?'Quest complete. Revisit this landmark in free flight.':q?q.brief:
        base?base.name+' air base. Land for repairs, fuel and weapons, or begin a flyover. H toggles landing assist.':
        plotted?'Fly to your waypoint. Open the map at any time to change course.':'Select a blue air base for a flyover or tap the map to plot your own route.'
    $('briefing').textContent=q&&!replay&&!revisit?instructions(q):description
    $('reward').textContent=q?(q.path.length>1&&!revisit?'Step '+(voyage.legs[selected]+1)+' / '+q.path.length+'   Â·   ':'')+q.reward:base?'Runway '+runwayNumber(base)+'   /   Services open':'54 Ã— 54 km   /   Open skies'
    $('depart').firstChild.textContent=replay?'Replay story':inFlight?(voyage.track===selected?'Resume flight':'Set course'):voyage.location?'Continue flight':'Begin flight'
    if(base)$('depart').firstChild.textContent='Fly over'
    $('closeChart').textContent=inFlight?'Cancel':'Back'
    $('guideToggle').hidden=selected===freeFlight&&!plotted
    $('guideToggle').setAttribute('aria-checked',plannedGuide)
    $('guideToggle').firstElementChild.textContent=plannedGuide?'On':'Off'
    $('saveHint').textContent=durable?'Progress saves on this device.':'Storage is unavailable. Progress lasts for this session.'
    drawChart(origin,q,dest(selected))
}
function drawChart(origin,q,p){
    const c=$('seaChart'),g=c.getContext('2d'),size=1600
    c.width=c.height=size
    g.drawImage(assets.chart.image,0,0,size,size)
    const at=x=>size*(.5+x/worldWidth),unit=size/worldWidth
    function line(a,b,color,w=1){
        g.beginPath()
        g.moveTo(...a);g.lineTo(...b);g.strokeStyle=color;g.lineWidth=w;g.stroke()
    }
    function caption(s,x,y,font,col='#ebf7ff'){
        g.shadowColor='#031023';g.shadowBlur=8;g.shadowOffsetY=2
        g.fillStyle=col;g.font=font;g.textAlign='center'
        g.fillText(s,x,y)
        g.shadowBlur=g.shadowOffsetY=0
    }
    for(let i=-25000;i<=25000;i+=5000){
        line([at(i),0],[at(i),size],'#b8e5fa2e',2)
        line([0,at(i)],[size,at(i)],'#b8e5fa2e',2)
    }
    g.lineWidth=2;g.strokeStyle='#beeaff44'
    g.strokeRect(at(-limit),at(-limit),limit*2*unit,limit*2*unit)
    const labels=[['F R O S T F A L L',-2500,-18600],['MIRROR SOUND',6000,-15800],['NORTH PASS',-14700,-11100],['CINDER ISLE',-21500,6900],['KESTREL',-9000,3800],['LANTERN STRAIT',16700,3400],['SUNWARD KEYS',-13300,18500],['BEACON BAY',20100,17400]]
    if(c.clientWidth<500)labels.splice(1,2)
    for(const [s,x,z] of labels)caption(s,at(x),at(z),'600 '+(c.clientWidth<500?35:26)+'px Bahnschrift, Arial','#d0e7ed')
    // North indicator and a true five-kilometre scale.
    caption('N',1502,70,'bold 28px Consolas')
    for(const b of bases){
        line([at(b.x),at(b.z-560)],[at(b.x),at(b.z+560)],'#07273a',14)
        line([at(b.x),at(b.z-560)],[at(b.x),at(b.z+560)],'#63e2ff',8)
    }
    for(const [x,col] of [[1477,'#fff'],[1527,'#7599ac']]){
        g.fillStyle=col;g.beginPath();g.moveTo(1502,79);g.lineTo(x,154);g.lineTo(1502,138);g.fill()
    }
    if(c.clientWidth>510){
        const l=5000*unit
        line([68,1510],[68+l,1510],'white',4)
        for(const x of [68,68+l])line([x,1501],[x,1518],'white',3)
        caption('5 KM',68+l/2,1491,'600 26px Consolas')
    }
    if(p){
        let last=origin
        for(const point of q?.path.length>1?q.path.slice(voyage.legs[selected]):[p]){
            g.setLineDash([15,10])
            line([at(last.x),at(last.z)],[at(point.x),at(point.z)],'#061927',9)
            line([at(last.x),at(last.z)],[at(point.x),at(point.z)],'#ffad60',5)
            g.setLineDash([])
            g.beginPath();g.arc(at(point.x),at(point.z),9,0,PI*2);g.fillStyle='#ffac62';g.fill()
            last=point
        }
    }
    g.save()
    g.translate(at(origin.x),at(origin.z))
    g.rotate(chartFrom==='home'?0:flight.heading)
    g.beginPath();g.moveTo(0,-32);g.lineTo(21,21);g.lineTo(0,11);g.lineTo(-21,21);g.closePath()
    g.strokeStyle='#041c2c';g.lineWidth=9;g.stroke();g.fillStyle='#fff';g.fill()
    g.restore()
    if(!voyage.location&&chartFrom==='home')caption('RESOLUTE',at(origin.x),at(origin.z)+65,'bold 26px Consolas')
}
$('seaChart').onclick=e=>{
    const r=e.currentTarget.getBoundingClientRect()
    const x=clamp(((e.clientX-r.left)/r.width-.5)*worldWidth,-limit+650,limit-650)
    const z=clamp(((e.clientY-r.top)/r.height-.5)*worldWidth,-limit+650,limit-650)
    plotted=V(x,terrain(x,z)+620,z)
    selected=freeFlight
    chime()
    refreshChart()
}
function depart(){
    const replay=!selected&&finished(0)
    if(replay){
        voyage.chapter=0
        voyage.legs[0]=0
        voyage.location=null
    }
    const old=voyage.track
    if(selected>0&&finished(selected)){
        plotted=destination(selected)
        selected=freeFlight
    }
    voyage.track=selected
    waypoint=selected===freeFlight?plotted:null
    if(destination())voyage.guided=plannedGuide
    saveAdventure()
    if(chartFrom==='home'||replay){launchMission(false,true);return}
    flight.guide=plannedGuide
    if(old!==selected||selected===freeFlight){
        clearEncounter()
        setCourse()
    }
    changeMode('air')
}

const landmarks=new T.Group(),windmills=[],gates=[],smokeSources=[]
let scanner,beaconLamp,delivery,landingPad,raft,transport
const propellers=[],signalLights=[]
function createLandmarks(){
    // Assemble the fixed parts once. Only the dish, turbine blades and lights move.
    const ivory=steel(0xd8d6c8),navy=steel(0x253647),paint=steel(0xee572c),iron=steel(0x71818a)
    const glass=steel(0x294760,.65,.21),lamp=new T.MeshBasicMaterial({color:0xffe898})
    const part=(g,geo,m,x,y,z)=>mesh(g,geo,m,x,y,z)
    const block=(g,m,x,y,z,w,h,d)=>part(g,new T.BoxGeometry(w,h,d),m,x,y,z)
    const drum=(g,m,x,y,z,top,bottom,h)=>part(g,new T.CylinderGeometry(top,bottom,h,20),m,x,y,z)
    const site=(x,z)=>{
        const obj=new T.Group()
        obj.position.set(x,terrain(x,z),z)
        landmarks.add(obj)
        return obj
    }
    const relay=site(-1828,-334)
    drum(relay,iron,0,-20,0,65,80,64)
    drum(relay,ivory,0,38,0,13,30,60)
    drum(relay,paint,0,55,0,18,20,9)
    for(const s of [-1,1]){
        block(relay,navy,0,78,s*11,7,42,6)
        block(relay,ivory,s*38,22,0,21,20,44)
        block(relay,glass,s*38,26,0,22,6,45)
    }
    batch(relay)
    scanner=new T.Group()
    scanner.position.y=100
    relay.add(scanner)
    const bowl=steel(0xe0e7eb,.51,.32,{side:T.DoubleSide})
    const dish=part(scanner,new T.SphereGeometry(70,42,18,0,PI*2,PI-.82,.82),bowl,0,50,0)
    dish.rotation.z=-.86
    dish.position.set(40,37,0)
    drum(scanner,iron,0,0,0,12,12,18).rotation.x=PI/2
    drum(scanner,navy,18,18,0,1,2,63).rotation.z=-.86
    beaconLamp=glow(0xff8825,100)
    beaconLamp.position.set(41,37,0)
    scanner.add(beaconLamp)
    for(const [x,z] of [[-5100,-19600],[19550,12200],[-22400,1340]])smokeSources.push(site(x,z))
    raft=smokeSources[0]
    part(raft,new T.TorusGeometry(7,1.5,9,24),paint,0,1.1,0).rotation.x=PI/2
    drum(raft,navy,0,.6,0,6,6,1)
    drum(raft,paint,0,2.4,0,1,6,3.4)
    batch(raft)
    landingPad=smokeSources[1]
    for(const s of [-1,1])for(const k of [-1,1]){
        drum(landingPad,paint,s*58,21,k*45,7,9,69)
        drum(landingPad,ivory,s*58,25,k*45,8,8,9)
        block(landingPad,navy,s*58,42,0,7,6,98)
        block(landingPad,iron,s*58,31,0,4,4,94).rotation.x=s*k*.4
    }
    block(landingPad,navy,0,55,0,146,12,114)
    block(landingPad,paint,0,62,0,149,3,117)
    block(landingPad,ivory,38,86,0,49,44,78)
    for(let i=0;i<4;i++)block(landingPad,glass,38,73+i*10,0,50,4,79)
    drum(landingPad,iron,42,135,21,2,4,74)
    drum(landingPad,lamp,42,174,21,2,2,5)
    drum(landingPad,navy,-36,68,0,33,33,11)
    part(landingPad,new T.RingGeometry(24,26,40),lamp,-36,74,0).rotation.x=-PI/2
    for(const s of [-1,1])block(landingPad,ivory,-36+10*s,74,0,4,1,28)
    block(landingPad,ivory,-36,74,0,20,1,4)
    batch(landingPad)
    const farm=site(-5800,20050)
    for(let i=0;i<15;i++){
        const z=i%2?850:-820,x=i*590
        const h=154+Math.sin(i*1.61)*24
        if(terrain(x+farm.position.x,z+farm.position.z)>0)continue
        drum(farm,ivory,x,h/2,z,4.3,8,h+18)
        drum(farm,paint,x,8,z,9,9,16)
        block(farm,ivory,x,h,z,12,12,29)
        const rotor=new T.Group()
        for(let k=0;k<3;k++){
            const a=k*PI*2/3
            drum(rotor,ivory,-49*Math.sin(a),49*Math.cos(a),0,.6,5.4,98).rotation.z=a
            block(rotor,paint,-95*Math.sin(a),95*Math.cos(a),0,2,9,1.2).rotation.z=a
        }
        drum(rotor,iron,0,0,0,7,7,12).rotation.x=PI/2
        batch(rotor)
        rotor.position.set(x+farm.position.x,h,z+farm.position.z+18)
        rotor.rotation.z=i*1.39
        windmills.push(rotor)
        landmarks.add(rotor)
    }
    batch(farm)
    for(const p of story[actBreak].path){
        const buoy=site(p.x,p.z)
        drum(buoy,paint,0,2,0,11,14,9)
        drum(buoy,navy,0,8,0,6,11,5)
        for(let i=0;i<5;i++)drum(buoy,i%2?ivory:paint,0,13+i*6,0,2.4,2.4,6)
        drum(buoy,navy,0,41,0,5,5,2)
        drum(buoy,lamp,0,44,0,2,2,5)
        batch(buoy)
        const light=glow(0xff6434,74)
        light.position.y=46
        buoy.add(light)
        signalLights.push(light)
    }
    // A high-wing rescue transport with two nacelles and independently turning propellers.
    transport=new T.Group()
    transport.name='Lark'
    const tube=(mat,x,y,z,r1,r2,length)=>{
        drum(transport,mat,x,y,z,r1,r2,length).rotation.x=-PI/2
    }
    tube(ivory,0,0,-1.6,1.83,2,14)
    tube(ivory,0,0,-9.53,.93,1.83,1.9)
    tube(navy,0,0,-10.92,.26,.95,.9)
    tube(ivory,0,0,9.5,2,.47,8.2)
    tube(paint,0,0,4,2.04,2.04,1.4)
    block(transport,glass,0,.79,-9.28,2.67,.87,1.26).rotation.x=.41
    block(transport,ivory,0,.8,-9.4,.12,1,1.57).rotation.x=.41
    block(transport,ivory,0,1.51,-1.1,29,.56,4.36)
    block(transport,ivory,0,3.1,11.3,.42,6.3,3.24).rotation.x=.31
    block(transport,paint,0,5.63,12.1,.47,1.12,3.31).rotation.x=.31
    block(transport,ivory,0,5.06,12,10.1,.33,2.76)
    for(const sign of [-1,1]){
        for(let i=0;i<9;i++)block(transport,glass,sign*1.855,.28,-6.35+1.05*i,.2,.51,.61)
        block(transport,paint,sign*14.28,1.53,-1.1,1.92,.62,4.41)
        block(transport,navy,sign*12.8,1.53,-1.1,.48,.61,4.41)
        tube(iron,sign*5.75,.69,-1.63,1,.65,5.61)
        tube(paint,sign*5.75,.69,-4.37,1.033,1.033,1.2)
        tube(navy,sign*5.75,.69,-5,.83,.83,.18)
        const rotor=new T.Group()
        for(let i=0;i<4;i++){
            const a=i*PI/2
            block(rotor,navy,1.42*Math.cos(a),1.42*Math.sin(a),0,2.75,.26,.12).rotation.z=a
            block(rotor,paint,2.72*Math.cos(a),2.72*Math.sin(a),0,.28,.27,.13).rotation.z=a
        }
        drum(rotor,iron,0,0,-.15,.14,.42,.94).rotation.x=-PI/2
        batch(rotor)
        rotor.position.set(sign*5.75,.69,-5.22)
        propellers.push(rotor)
    }
    batch(transport)
    transport.add(...propellers)
    transport.visible=false
    landmarks.add(transport)
    // Gates share a luminous segmented rim, with separate silhouettes for each pass.
    const neon=new T.MeshBasicMaterial({color:0xffbc51,side:T.DoubleSide,transparent:true,opacity:.91,toneMapped:false})
    const edge=new T.MeshBasicMaterial({color:0xfffbce,side:T.DoubleSide,toneMapped:false})
    const gate=new T.Group()
    part(gate,new T.RingGeometry(.983,1,96),neon,0,0,0)
    for(let k=0;k<16;k++){
        const a=k*PI/8
        part(gate,new T.RingGeometry(1.015,1.055,8,1,a+.04,.28),neon,0,0,0)
        part(gate,new T.RingGeometry(.959,1.07,4,1,a-.012,.024),edge,0,0,0)
    }
    batch(gate)
    for(let i=0;i<3;i++){gates.push(gate.clone());landmarks.add(gates[i])}
    delivery=new T.Group()
    part(delivery,new T.SphereGeometry(10,18,9,0,2*PI,0,PI*.5),paint,0,13,0)
    for(const s of [-1,1]){
        block(delivery,ivory,s*4.7,6.8,0,.23,15,.23).rotation.z=-s*.63
        block(delivery,ivory,0,6.8,s*4.7,.23,15,.23).rotation.x=s*.63
    }
    block(delivery,navy,0,0,0,5,4,5)
    block(delivery,ivory,0,0,0,1,4.1,5.1)
    batch(delivery)
    landmarks.add(delivery)
    landmarks.visible=false
    scene.add(landmarks)
}
function placeGates(){
    const q=quest()
    gates.forEach((g,i)=>{
        g.visible=q?.type==='gate'&&i>=voyage.legs[voyage.track]
        if(!g.visible)return
        const p=q.path[i],next=q.path[i+1]||p,prev=q.path[i-1]||p
        g.position.copy(p)
        g.rotation.y=Math.atan2(next.x-prev.x,next.z-prev.z)
        g.scale.setScalar(q===jobs[1]?215:385)
    })
}
function animateLandmarks(dt){
    for(const light of signalLights)light.material.opacity=.12+.88*Math.max(0,Math.cos(flight.time*5))**8
    if(transport.visible)for(const rotor of propellers)rotor.rotation.z+=dt*42
    scanner.rotation.y+=dt*.52
    beaconLamp.material.opacity=.56+.4*Math.sin(flight.time*4)
    for(const rotor of windmills)rotor.rotation.z-=dt*.89
    for(const [i,obj] of smokeSources.entries()){
        const p=obj.position
        if(range(p)>6800||Math.random()>dt*(i===2?4:11))continue
        if(i!==2&&quest()!==(i?jobs[2]:story[2]))continue
        const ash=i===2
        particle(p.clone().add(V(i===1?-36:0,i===1?76:5,0)),V(ash?38:9,ash?151:54,5),ash?9:5,
            ash?335:35,ash?0x524940:0xff5416,true)
    }
}
function adventureWeather(){
    const {x,z}=player.position
    const storm=clamp(1-Math.hypot((x+8250)/9400,(z+11000)/8300))
    return Math.max(clamp(storm*1.55),.4*clamp((-z-14000)/6000),.53*clamp((-x-14700)/7800))
}

function clearEncounter(){
    for(const e of enemies){
        if(e.ship)e.obj.visible=false
        else {clearTrails(e.obj);scene.remove(e.obj)}
    }
    enemies.length=0
    while(rockets.length)removeRocket(rockets.length-1)
    setTarget(null)
    flight.encounter=false
}
function setCourse(){
    const f=flight,q=quest()
    transport.visible=q?.type==='escort'
    f.linkTime=0
    f.orbit=0
    if(transport.visible)moveTransport(0)
    const p=destination()
    f.scan=0
    f.encounter=false
    f.ready=false
    f.guide=f.guide&&!!p
    delivery.visible=false
    stick.active=false
    placeGates()
    f.dialogStart=f.time+Math.max(0,f.noteTime)
    if(q?.cue)radio(q.cue)
    if(!p)announce('Free flight   /   Explore',3)
}
function startAdventure(){
    const p=player.position,f=flight
    if(!landmarks.children.length)createLandmarks()
    landmarks.visible=true
    delivery.visible=false
    phase('combat')
    if(voyage.location)p.fromArray(voyage.location)
    else p.set(0,820,baseZ)
    p.y=Math.max(p.y,terrain(p.x,p.z)+490,580)
    const to=destination()
    Object.assign(f,{heading:to?Math.atan2(to.x-p.x,p.z-to.z):0,speed:212,gear:false,saveIn:5,guide:voyage.guided})
    face(player,f.heading,0,0)
    ahead.copy(forward(f.heading))
    setCourse()
}
function encounter(q){
    const f=flight
    f.encounter=true
    if(q.type==='air'){
        f.wave=(q.wave||1)-1
        waveStart()
        if(!q.wave)radio('bandits')
    }else{
        const e=strikeGroup[0]
        e.obj.position.copy(q.path[0]).setY(16)
        e.obj.rotation.y=-1.35
        e.obj.visible=true
        e.vel.set(0,0,0)
        resetWarship(e)
        enemies.push(e)
        setTarget(e)
        f.hostileTimer=9
        radio('strait')
    }
    announce(q.type==='sea'?'Sink the destroyer':q.wave===3?'Kite   /   Ace formation':q.wave?'Intercept the patrol':'Intercept both fighters',2.8)
}
function advanceQuest(){
    const f=flight,i=voyage.track
    clearEncounter()
    f.hp=Math.min(f.hp+25,100)
    setAmmo(activeJet.ammo)
    f.reload=0
    f.score+=i?1500:1000
    if(i){
        voyage.done|=1<<(i-1)
        voyage.track=finished(0)?freeFlight:0
    }else voyage.chapter++
    voyage.legs[i]=0
    checkpoint()
    for(const [n,hz] of [523,659,784].entries())tone(hz,hz,.45,.18,false,n*.12)
    const upgrades=['','Flares upgraded','Boost upgraded','Hull repair online','Faster rearming','Faster locks']
    announce(i?'Quest complete   /   '+upgrades[i]:'Chapter '+numberTag(voyage.chapter)+' complete   /   '+story[voyage.chapter-1].name,3.25)
    setCourse()
    if(i)radio('bonus')
}
function adventureAction(){
    const f=flight,q=quest()
    if(!f.ready||!q||f.scan)return
    if(q.type==='scan'){
        f.scan=.001
        tone(486,1150,1.9,.14)
    }else if(q.type==='drop'){
        delivery.visible=true
        f.ready=false
        f.dropFrom=player.position.clone().add(V(0,-6,0))
        f.dropTo=destination().clone().add(V(q===jobs[2]?-36:12,0,0)).setY(q===jobs[2]?76:2)
        f.dropTime=f.time
        f.dropDuration=clamp(f.dropFrom.distanceTo(f.dropTo)/123,6,12)
        delivery.position.copy(f.dropFrom)
        sfx('latch',.54,1.11)
    }
}
function flyEscort(dt){
    const f=flight
    for(const [i,jet] of wingmen.entries()){
        const join=!voyage.track&&[4,5,8,9].includes(voyage.chapter)
        if(join){
            const dir=i?1:-1
            const spot=player.position.clone().addScaledVector(side,dir*77).addScaledVector(ahead,97+i*22)
            spot.y=Math.max(terrain(spot.x,spot.z)+75,spot.y-9)
            if(!jet.visible)jet.position.copy(spot).addScaledVector(side,dir*146).addScaledVector(ahead,210)
            jet.position.lerp(spot,1-Math.exp(-dt*4.3))
            face(jet,f.heading,f.pitch,f.bank*.84)
        }
        jet.visible=join
    }
}
function moveTransport(dt){
    const f=flight,center=quest().path[0]
    const a=f.orbit+=dt*.12
    transport.position.copy(center).add(V(Math.cos(a)*900,12*Math.sin(a*2),-Math.sin(a)*900))
    face(transport,-a,.026*Math.cos(a*2),-.23)
}
function adventureStep(dt){
    const f=flight,q=quest(),p=destination(),pos=player.position
    f.ready=false
    flyEscort(dt)
    if(transport.visible)moveTransport(dt)
    if((f.saveIn-=dt)<=0){
        if(!f.encounter)checkpoint()
        f.saveIn=6
    }
    if((voyage.done&4)&&!f.encounter)f.hp=Math.min(100,f.hp+dt*2.5)
    if(!p)return
    const d=range(p)
    if(!q){
        if(d<(baseAt(waypoint)?140:485)){
            const base=baseAt(waypoint)
            waypoint=null
            f.guide=false
            announce(base?base.name+' air base    /    Manual flight':'Waypoint reached',3)
            checkpoint()
        }
        return
    }
    if(q.type==='gate'){
        const i=voyage.legs[voyage.track],g=gates[i]
        const v=g.worldToLocal(pos.clone())
        if(Math.abs(v.z)<.1&&Math.hypot(v.x,v.y)<1){
            tone(770,1240,.34,.26)
            if(i===q.path.length-1)advanceQuest()
            else{
                voyage.legs[voyage.track]++
                g.visible=false
                announce('Gate '+(i+1)+'   /   3',1.6)
                checkpoint()
            }
        }
    }else if(q.type==='scan'){
        f.ready=pos.distanceTo(p)<1480
        if(!f.ready)f.scan=0
        if(f.scan&&(f.scan+=dt)>=2){
            if(voyage.legs[voyage.track]+1===q.path.length)advanceQuest()
            else{
                voyage.legs[voyage.track]++
                f.scan=0;f.ready=false
                checkpoint()
                announce('First fix   /   Scan the second buoy',2.6)
                tone(690,1200,.42,.19)
            }
        }
    }else if(q.type==='escort'){
        const close=p.distanceTo(pos)<650
        if(close)f.linkTime+=dt
        if(f.linkTime>=12)advanceQuest()
    }else if(q.type==='drop'){
        if(delivery.visible){
            const t=clamp((f.time-f.dropTime)/f.dropDuration)
            delivery.position.lerpVectors(f.dropFrom,f.dropTo,1-(1-t)**1.65)
            delivery.position.y=f.dropFrom.y+(f.dropTo.y-f.dropFrom.y)*t
            delivery.rotation.z=Math.sin(t*17)*.14
            if(t>=1)advanceQuest()
        }else f.ready=d<1250&&pos.y<850&&pos.y>(q===jobs[2]?130:65)
    }else if(q.type==='home'){
        if(deckDistance(pos)<2390)startRecovery()
    }else if(!f.encounter){
        if(d<(q.type==='sea'?4150:2850))encounter(q)
    }else if(!enemies.length)advanceQuest()
    else if(q.type==='sea'){
        const e=enemies[0]
        if(e.health<120)exhaustSmoke(e,e.obj.position,9,true)
    }
}
// A pilot can take the controls at any point. Guidance follows the terrain ahead.
function guidance(){
    const f=flight,pos=player.position,bound=Math.max(Math.abs(pos.x),Math.abs(pos.z))
    if(bound>limit)f.returning=true
    if(bound<limit-1250)f.returning=false
    const enemy=target&&f.encounter
    const p=f.returning?V(0,1400,0):!f.guide?null:enemy?aimPoint(target):destination()
    if(!p)return
    const d=range(p)
    const a=angle(Math.atan2(p.x-pos.x,pos.z-p.z)-f.heading)
    let h=p.y
    if(enemy)h=target.ship?Math.max(260,d*.17):Math.max(275,p.y)
    let safe=160
    for(let i=0;i<=8;i++){
        const probe=forward(f.heading).multiplyScalar(i*255).add(pos)
        safe=Math.max(safe,terrain(probe.x,probe.z)+166)
    }
    const slope=clamp((Math.max(h,safe)-pos.y)/clamp(d*.46,330,1700),-.73,.9)
    const escort=transport.visible&&!f.returning
    const speed=escort&&d<1350?clamp(104+(d-165)*.29,90,254):undefined
    return {turn:clamp(a*2.14,-1,1),pitch:clamp((Math.atan(slope)-f.pitch)*3.6,-1,1),slow:Math.abs(a)>1.1||d<1750,enemy,speed}
}
function adventureTask(){
    const f=flight,q=quest()
    if(!q)return waypoint?'Reach waypoint':'Choose a destination'
    if(q.type==='gate')return 'Fly through gate '+(voyage.legs[voyage.track]+1)+' / 3'
    if(q.type==='drop'){
        if(delivery.visible)return 'Supplies away   '+Math.ceil(f.dropDuration-f.time+f.dropTime)+' s'
        if(range(destination())<2200&&player.position.y>=850)return 'Descend below 850 m'
        if(player.position.y<=(q===jobs[2]?130:65))return 'Climb to 200 m'
        return 'Drop supplies'
    }
    if(q.type==='scan')return q.path.length>1?'Scan buoy '+(voyage.legs[0]+1)+' / 2':q===jobs[0]?'Scan the plume':'Scan the relay'
    if(q.type==='escort')return (transport.position.distanceTo(player.position)<650?'Linking   ':'Get within 650 m   ')+Math.floor(f.linkTime)+' / 12 s'
    if(q.type==='air')return f.encounter?'Fighters left   '+enemies.length:q.wave===3?'Intercept Kite':q.wave?'Find the patrol':'Find Echo flight'
    if(q.type==='sea')return 'Sink the destroyer'
    return 'Return to Resolute'
}
function adventureHUD(s,pad,top,touch,small){
    const f=flight,p=destination(),q=quest()
    const gold='#ffbf68',a=clamp(s,.83,1.48),w=Math.min(W*(small?.54:.32),258*a)
    const field=!q&&baseAt(waypoint)
    const name=q?.name||(field?field.name+' air base':'Free flight'),action=field?'Fly over runway '+runwayNumber(field):adventureTask()
    const age=f.time-f.dialogStart
    const message=age>=0&&age%8<7&&q?.calls?.[Math.floor(age/8)]
    $('transmission').hidden=!message||f.noteTime>0||f.encounter||f.ready
    if(message&&$('speech').textContent!==message[1]){
        $('sender').textContent=message[0]
        $('speech').textContent=message[1]
    }
    const combat=f.encounter
    const guide=f.guide?'GUIDE ON':'MANUAL'
    plate(pad-9,top-21*a,w,65*a,'#05192dbc')
    plate(pad-9,top-21*a,3,65*a,hot)
    text(name.toUpperCase(),pad,top-4*a,16*a,gold,'left')
    text(action.toUpperCase(),pad,top+17*a,13*a,snow,'left')
    text(touch?guide:'M  MAP    /    H  '+guide,pad,top+34*a,12*a,ice,'left')
    if(touch){
        $('guideBtn').classList.toggle('active',f.guide)
        const btn=document.querySelector('#touch [data-key="Space"]')
        const label=q&&!combat?q.type==='scan'?'Scan':q.type==='drop'?'Drop':'':'Gun'
        if(btn.textContent!==label)btn.textContent=label
        btn.hidden=!label
        btn.classList.toggle('active',f.ready)
    }
    if(combat&&!touch&&!view){
        const hint=f.lock===1?'F    FIRE '+activeJet.weapon.toUpperCase()+'    /    SPACE    GUN':'KEEP TARGET IN SIGHT FOR A LOCK'
        plate(W/2-151*a,H*.85,302*a,30*a,'#031524ba')
        text(hint,W/2,H*.85+15*a,13*a,f.lock===1?green:snow)
    }
    if(!p||combat)return
    const escort=q?.type==='escort',d=escort?p.distanceTo(player.position):range(p),v=project(p),ck=q?.type==='gate',ready=f.ready
    if(escort){
        const width=Math.min(250*a,W*.55)
        plate(W/2-width/2,H*.762,width,5,'#071729cc')
        plate(W/2-width/2,H*.762,width*f.linkTime/12,5,d<650?green:gold)
    }
    const visible=!v.behind&&v.x>45&&v.x<W-45&&v.y>top+76&&v.y<H*.77
    const distance=d>1000?km(d).toUpperCase():Math.round(d)+' M'
    const line=ready||escort&&d<650?green:gold
    if(visible){
        const x=v.x,y=v.y,r=a*(ck&&d<1900?7:16)
        if(!ck||d>1800){
            trace([[x,y-r],[x+r,y],[x,y+r],[x-r,y],[x,y-r]],line,2.4)
            circle(x,y,3*a,snow,1.8)
        }
        if(f.scan)circle(x,y,r+9*a,green,4,-PI/2,PI*f.scan-PI/2)
        const ly=y-r-19*a
        plate(x-40*a,ly-11*a,80*a,22*a,'#091824b5')
        text(distance,x,ly,14*a,line)
    }else{
        const delta=angle(Math.atan2(p.x-player.position.x,player.position.z-p.z)-f.heading)
        const dir=delta<0?-1:1
        const x=W/2+dir*.28*W,y=H*.34
        trace([[x-12*dir,y-11],[x,y],[x-12*dir,y+11]],line,3)
        text(distance,x,y+24*a,14*a,line)
    }
    if(!view&&!touch){
        const h=Math.atan2(p.x-player.position.x,player.position.z-p.z)-f.heading
        const r=clamp(d/3370)*65*s
        circle(pad+75*s+Math.sin(h)*r,H-pad-70*s-Math.cos(h)*r,5,gold,3)
    }
    const msg=f.scan?'SCANNING   '+Math.floor(f.scan*50)+'%':ready?(touch?'TAP  ':'SPACE   /   ')+(q.type==='scan'?'SCAN':'DROP SUPPLIES'):
        !touch&&!small&&f.time<14?'WASD    TAKE CONTROL        SHIFT    BOOST        ESC    PAUSE':''
    if(msg){
        const width=Math.min(W-12,(msg.length*8.8+42)*a)
        const y=H*(touch?.68:view?.64:.865)
        plate(W/2-width/2,y-18*a,width,36*a,ready?'#ff963d':'#071727b8')
        text(msg,W/2,y,(ready?16:13)*a,ready?'#091627':snow)
    }
}

// The targeting camera uses the live scene, including the parachute's flight to the drop zone.
const sensor=new T.PerspectiveCamera(32,1.6,1,17000)
function renderSensor(){
    const f=flight,q=quest()
    if(!q||!['scan','drop'].includes(q.type)||view||W<860||H<480||touchScreen||f.phase!=='combat')return
    const p=destination()
    if(range(p)>3250&&!delivery.visible)return
    const relay=q===story[0],ash=q===jobs[0],pad=q===jobs[2],buoy=q===story[actBreak]
    const focus=p.clone().setY(relay?218:ash?720:pad?82:buoy?26:9)
    const width=Math.round(Math.min(W*.214,H*.36)),height=Math.round(width/1.6)
    const x=W-width-Math.round(W*.039),y=Math.round(H*.178)
    if(delivery.visible){
        focus.copy(delivery.position).y+=7
        sensor.position.copy(focus).add(V(52,42,80))
    }else{
        sensor.position.lerpVectors(focus,player.position,.96)
        sensor.position.y+=22
    }
    const span=delivery.visible?72:relay?322:ash?1550:pad?243:110
    sensor.fov=clamp(2*Math.atan(span*.5/sensor.position.distanceTo(focus))*180/PI,1.5,84)
    sensor.lookAt(focus)
    sensor.updateProjectionMatrix()
    renderer.setScissorTest(true)
    renderer.setScissor(x,H-y-height,width,height)
    renderer.setViewport(x,H-y-height,width,height)
    renderer.shadowMap.autoUpdate=false
    renderer.render(scene,sensor)
    renderer.shadowMap.autoUpdate=true
    renderer.setScissorTest(false)
    renderer.setViewport(0,0,W,H)
    ctx.save()
    ctx.strokeStyle='#e3f5faaa'
    ctx.strokeRect(x,y,width,height)
    plate(x,y+height-22,width,22,'#041525dc')
    text(delivery.visible?'CARGO':relay?'RELAY':ash?'CALDERA':pad?'STATION':buoy?'BUOY':'ECHO 03',x+10,y+height-6,12,ice,'left')
    text(f.scan?'SCANNING':'OPTICAL',x+width-10,y+height-6,12,f.scan?green:snow,'right')
    for(const sx of [-1,1])for(const sy of [-1,1]){
        const u=x+width/2+sx*width*.235,v=y+height/2+sy*height*.26
        trace([[u-10*sx,v],[u,v],[u,v-10*sy]],'#ffffffcb',1.5)
    }
    ctx.restore()
}

// Preferences are independent of the story checkpoint and hangar selection.
const prefsKey='afterburn-settings-v1'
const channels={main:'Master',engine:'Engines',effects:'Weapons & impacts',voice:'Radio',air:'Wind & weather',alerts:'Alerts & interface'}
const volumes={},buses={}
let lighting='cycle',filmMode='inset',graphics='auto'
function setGraphics(value){
    graphics=$('detailMode').value=value
    quality=({auto:1,high:1,medium:.8,low:.58})[value]
    frames=0
    if(W)resize()
}
function refreshAudio(){
    refreshSpeakers()
    $('mixToggle').setAttribute('aria-checked',String(audioOn))
    $('mixToggle').textContent=audioOn?'On':'Muted'
    $('sound').querySelector('use').setAttribute('href',audioOn?'#speaker':'#muted')
    $('sound').title=audioOn?'Mute audio (M)':'Enable audio (M)'
    $('sound').setAttribute('aria-label',$('sound').title)
    if(!master)return
    master.gain.setTargetAtTime(audioOn?.44*volumes.main:0,ac.currentTime,.014)
    for(const [id,bus] of Object.entries(buses))bus.gain.setTargetAtTime(volumes[id],ac.currentTime,.014)
    if(radioSource&&!radioSource.bus)radioSource.volume=audioOn?.63*volumes.main*volumes.voice:0
}
function savePrefs(){
    try{localStorage.setItem(prefsKey,JSON.stringify({volumes,lighting,filmMode,audioOn,graphics}))}
    catch{$('settingHint').textContent='Changes apply to this session. Browser storage is unavailable.'}
}
function restorePrefs(saved){
    const valid=(id,value)=>Array.from($(id).options).some(o=>o.value===value)
    audioOn=saved?.audioOn!==false
    setGraphics(valid('detailMode',saved?.graphics)?saved.graphics:'auto')
    lighting=$('dayMode').value=valid('dayMode',saved?.lighting)?saved.lighting:'cycle'
    filmMode=$('filmMode').value=valid('filmMode',saved?.filmMode)?saved.filmMode:reduced?'manual':'inset'
    for(const id in channels){
        const amount=saved?.volumes?.[id]
        volumes[id]=Number.isFinite(amount)?clamp(amount):1
        $('level-'+id).value=Math.round(volumes[id]*100)
        $('val-'+id).value=$('level-'+id).value+'%'
    }
    refreshAudio()
}
function initSettings(){
    for(const [id,name] of Object.entries(channels)){
        const row=document.createElement('div')
        row.innerHTML='<label for="level-'+id+'">'+name+'</label><input type="range" min="0" max="100" id="level-'+id+'"><output for="level-'+id+'" id="val-'+id+'"></output>'
        $('mixer').append(row)
        $('level-'+id).oninput=e=>{
            volumes[id]=Number(e.target.value)/100
            $('val-'+id).value=e.target.value+'%'
            refreshAudio()
            savePrefs()
        }
        $('level-'+id).onchange=()=>{if(id==='alerts'||id==='main')chime()}
    }
    let saved
    try{saved=JSON.parse(localStorage.getItem(prefsKey))}catch{}
    restorePrefs(saved)
    $('settingsBtn').onclick=$('pauseSettings').onclick=()=>{
        chime()
        $('settings').showModal()
        $('settings').scrollTop=0
    }
    $('settingsDone').onclick=()=>$('settings').close()
    $('settings').onclose=()=>{last=performance.now()}
    $('defaults').onclick=()=>{restorePrefs();savePrefs();chime()}
    $('mixToggle').onclick=toggleAudio
    $('dayMode').onchange=e=>{lighting=e.target.value;savePrefs()}
    $('detailMode').onchange=e=>{setGraphics(e.target.value);savePrefs()}
    $('filmMode').onchange=e=>{filmMode=e.target.value;endFilm();savePrefs()}
}

// These sites share the height field used by the terrain mesh, guidance and collisions.
const bases=[
    {name:'Kestrel',x:-2600,z:1340,y:28},
    {name:'Lantern',x:14900,z:-1650,y:68},
    {name:'North Pass',x:-15100,z:-9350,y:84}
]
const patrols=[],shipping=[],airTraffic=new T.Group()
function gradeAirfields(){
    const k=worldWidth/(mapSize-1)
    for(const b of bases){
        const cx=(worldWidth/2+b.x)/k,cz=(worldWidth/2+b.z)/k
        for(let j=Math.floor(cz-900/k);j<=cz+900/k;j++)for(let i=Math.floor(cx-500/k);i<=cx+500/k;i++){
            const dx=Math.max(0,Math.abs((i-cx)*k)-225),dz=Math.max(0,Math.abs((j-cz)*k)-650)
            const a=clamp(1-Math.hypot(dx,dz)/223),pixel=j*mapSize+i
            pixels[pixel]=Math.round(pixels[pixel]+((b.y+180)/8-pixels[pixel])*a*a*(3-2*a))
        }
        for(let j=-550;j<=550;j+=110)for(let i=-120;i<=120;i+=120)
            clearings.push({x:b.x+i,z:b.z+j,r:100})
    }
}
function baseAt(p){return p&&bases.find(b=>range(p,b)<5)}
function flyToBase(b){
    chime()
    plotted=V(b.x,b.y+335,b.z)
    selected=freeFlight
    plannedGuide=true
    refreshChart()
}
function fieldPins(){
    // Offset the small markers from nearby story pins and draw a leader to the runway.
    const width=$('plot').clientWidth
    for(const [i,b] of bases.entries()){
        const button=document.createElement('button')
        button.className='airstrip'
        button.title=b.name+' air base'
        button.setAttribute('aria-label','Fly to '+button.title)
        button.setAttribute('aria-pressed',selected===freeFlight&&baseAt(plotted)===b)
        const px=width*(.5+b.x/worldWidth),py=width*(.5+b.z/worldWidth)
        const dx=i===0?-42:i===1?Math.min(44,width-px-20):18
        const dy=i===2?42:i===0?(width<580?34:-25):24
        const deg=Math.atan2(-dy,-dx)
        button.style.left=px+dx+'px'
        button.style.top=py+dy+'px'
        button.innerHTML='<i style="width:'+Math.hypot(dx,dy)+'px;transform:rotate('+deg+'rad)"></i>'+icon('plane')
        button.onclick=()=>flyToBase(b)
        $('pins').append(button)
    }
}
function runwayPaint(){
    const map=canvasTex(2048,(c,n)=>{
        c.canvas.width=512
        const rand=randomSource(151)
        c.scale(512/300,n/1160)
        c.translate(105,580)
        c.fillStyle='#474b4c'
        c.fillRect(-32,-570,64,1140)
        c.fillStyle='#686c6c'
        c.fillRect(53,-502,21,1004)
        c.fillRect(65,-292,106,584)
        for(const z of [-500,-235,0,235,500])c.fillRect(32,z-11,34,22)
        c.fillStyle='#555a5a'
        c.fillRect(-80,-463,10,926)
        for(const s of [-1,1]){
            c.beginPath();c.arc(-75,463*s,11,0,PI*2);c.fill()
        }
        c.fillStyle='#e6e2c7'
        for(let z=-445;z<450;z+=16)c.fillRect(-75.25,z,.5,8)
        for(let i=0;i<65000;i++){
            c.fillStyle=rand()<.5?'#eeeeee13':'#00000012'
            const apron=rand()<.43
            c.fillRect(apron?53+rand()*116:rand()*62-31,rand()*(apron?580:1130)-(apron?290:565),1,rand()*4)
        }
        c.fillStyle='#ebecde'
        for(let i=-400;i<=400;i+=40)c.fillRect(-.86,i-10,1.72,20)
        for(let j=0;j<2;j++){
            c.save()
            c.rotate(j*PI)
            c.fillRect(-29,-568,1,1136)
            c.fillRect(-28,-555,56,2)
            for(let i=-6;i<6;i++)c.fillRect(4*i+.8,-548,2.4,28)
            c.textAlign='center'
            c.font='bold 25px Arial'
            c.fillText(j?'18':'36',0,506)
            for(const side of [-1,1]){
                c.fillRect(side*14-3,-414,6,28)
                for(let k=0;k<3;k++)c.fillRect(side*(13+k*3)-.6,-335,1.2,22)
                for(let k=0;k<45;k++){
                    c.fillStyle='#13141722'
                    c.fillRect(side*(3+rand()*5),-444+rand()*50,.35,45+rand()*150)
                    c.fillStyle='#ebecde'
                }
            }
            c.restore()
        }
        c.fillStyle='#edbc4e'
        c.fillRect(63,-504,.9,1008)
        for(const z of [-500,-235,0,235,500])c.fillRect(31,z,33,.88)
        for(let z=-240;z<=240;z+=40){
            c.fillRect(76,z,52,.76)
            c.fillRect(127,z-8,.76,16)
        }
        c.strokeStyle='#dce4d4';c.lineWidth=1.6
        c.beginPath();c.arc(119,375,23,0,PI*2);c.stroke()
        c.fillStyle=c.strokeStyle;c.font='bold 31px Arial';c.fillText('H',108,386)
    })
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=8
    return steel(0xffffff,.08,.91,{map,alphaTest:.46})
}
function lamps(parent,points,color,size){
    const geo=new T.BufferGeometry().setFromPoints(points)
    const mat=new T.PointsMaterial({map:glowTex,size,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
    const lights=new T.Points(geo,mat)
    parent.add(lights)
    return lights
}
function operationsModels(){
    const grey=steel(0x919998),dark=steel(0x273442),white=steel(0xdee4dd),orange=steel(0xe44b1e),green=steel(0x59634d),blue=steel(0x244555,.58,.25)
    const group=()=>new T.Group()
    const block=(g,m,x,y,z,w,h,d)=>mesh(g,new T.BoxGeometry(w,h,d),m,x,y,z)
    const tube=(g,m,x,y,z,r,h,r2=r)=>mesh(g,new T.CylinderGeometry(r,r2,h,14),m,x,y,z)
    const pod=(g,m,x,y,z,w,h,d)=>mesh(g,new T.SphereGeometry(1,16,9).scale(w,h,d),m,x,y,z)
    const pack=g=>{batch(g);for(const o of g.children)o.castShadow=o.receiveShadow=false;return g}
    const vehicle=group()
    block(vehicle,dark,0,.98,0,3.2,1.1,8.7)
    block(vehicle,green,0,2.55,1.35,3.4,2.35,5.9)
    block(vehicle,green,0,2.1,-3.1,3.4,2.7,2.72)
    block(vehicle,blue,0,2.52,-3.62,3.5,.96,1.73)
    for(const z of [-3,1,3])tube(vehicle,dark,0,.73,z,.73,3.7).rotation.z=PI/2
    pack(vehicle)
    lamps(vehicle,[V(-1,1.4,-4.5),V(1,1.4,-4.5)],0xffeaaf,6)
    const helicopter=group()
    pod(helicopter,white,0,0,0,2,2.05,4.9)
    pod(helicopter,blue,0,.25,-2.31,1.91,1.62,2.86)
    pod(helicopter,orange,0,1.29,1,1.35,1.24,3.44)
    tube(helicopter,orange,0,.47,7.4,.34,10,1.12).rotation.x=1.47
    tube(helicopter,dark,0,2.51,0,.28,1.42)
    block(helicopter,orange,0,2,12,.34,4.7,1.54).rotation.x=.29
    block(helicopter,dark,0,.7,10.14,5.4,.22,1.25)
    for(const s of [-1,1]){
        block(helicopter,dark,s*1.57,-2.36,0,.18,.18,7)
        for(const z of [-1.45,1.4])block(helicopter,dark,s*1.38,-1.95,z,.15,1.11,.19).rotation.z=s*.38
        for(const z of [-.12,1.29])block(helicopter,blue,s*1.83,.37,z,.32,1.4,1.15)
    }
    pack(helicopter)
    for(const tail of [false,true]){
        const hub=group()
        const r=tail?1.69:9
        for(let i=0;i<4;i++){
            const a=i*PI*.5
            block(hub,dark,Math.sin(a)*r*.5,0,Math.cos(a)*r*.5,.056*r,.095,r).rotation.y=a
            block(hub,white,Math.sin(a)*r*.96,0,Math.cos(a)*r*.96,.057*r,.108,r*.088).rotation.y=a
        }
        hub.name=tail?'Tail rotor':'Main rotor'
        hub.position.set(tail?.52:0,tail?2.31:3.19,tail?12:0)
        if(tail)hub.rotation.z=PI/2
        helicopter.add(pack(hub))
    }
    lamps(helicopter,[V(0,4.32,12.7)],0xff502e,18)
    const field=group(),buildings=group()
    mesh(field,new T.PlaneGeometry(300,1160),runwayPaint(),45,.68,0).rotation.x=-PI/2
    block(buildings,grey,119,.25,375,54,.75,54)
    for(let i=-2;i<=2;i++){
        const z=i*110
        block(buildings,dark,155,11,z,54,22,74)
        block(buildings,grey,160,11,z,55,22,78)
        block(buildings,blue,158,14,z,57,5,78.5)
        for(const s of [-1,1])block(buildings,white,156,24,z+20*s,66,2,42).rotation.x=.17*s
        for(let j=-3;j<=3;j++)block(buildings,white,128,10,z+j*10,.9,20,1)
        for(let j=-2;j<=2;j++)block(buildings,grey,149+6*j,8,z,1.3,16,79)
        block(buildings,orange,127.6,19,z,1.4,2,73)
    }
    // Control tower, glazing, antenna and revetted fuel tanks.
    block(buildings,white,109,21,-363,16,42,16)
    for(const y of [18,28,39])block(buildings,orange,109,y,-363,16.2,3,16.2)
    tube(buildings,dark,109,44,-363,18,5,12)
    tube(buildings,blue,109,50,-363,16,8,14)
    tube(buildings,grey,109,55,-363,18,2)
    tube(buildings,white,109,64,-363,.54,18)
    for(let i=0;i<3;i++){
        tube(buildings,grey,154,7,-336-i*34,13,14)
        tube(buildings,white,154,14,-336-i*34,13.4,2)
    }
    field.add(pack(buildings))
    const sides=[],approach=[],taxi=[]
    for(const s of [-1,1]){
        for(let k=-550;k<=550;k+=25)sides.push(V(s*30,1.22,k))
        for(let k=-30;k<=30;k+=3)approach.push(V(k,1.27,s*563))
        for(let k=-500;k<=500;k+=20)taxi.push(V(64+s*11,1.1,k))
    }
    lamps(field,sides,0xffecca,14)
    lamps(field,approach,0x44ffc7,12)
    lamps(field,taxi,0x58baff,10)
    lamps(field,[V(109,74,-363)],0xff3012,29)
    const apron=[]
    for(let z=-220;z<=220;z+=110)for(const s of [-1,1])apron.push(V(126,17,z+29*s))
    for(let i=0;i<14;i++)apron.push(V(109+16*Math.sin(i*.45),51,-363+16*Math.cos(i*.45)))
    lamps(field,apron,0xffb859,19)
    const vessel=group()
    block(vessel,dark,0,2,0,18,11,102)
    block(vessel,orange,0,1,0,18.15,4,102)
    for(let i=0;i<10;i++)block(vessel,dark,0,2.5,-51-i*1.5,18-i*1.65,10,2)
    block(vessel,white,0,14,36,15,14,17)
    block(vessel,blue,0,19,36,16,2,18)
    block(vessel,white,0,21,36,18,1,18)
    for(const s of [-1,1])tube(vessel,orange,s*4,24,42,1.5,7)
    for(let z=0;z<5;z++)for(let x=-2;x<=2;x++){
        const count=1+Math.abs(x+z)%3
        for(let j=0;j<count;j++)block(vessel,[orange,blue,white,green][(x+z*3+j+4)%4],x*3.34,9+j*3,-42+z*14.3,3.22,2.97,13.8)
    }
    pack(vessel)
    lamps(vessel,[V(0,23,38),V(0,8,-63)],0xffce76,29)
    const wash=fleetTypes[0].getObjectByName('Wake').clone()
    wash.scale.set(.98,.79,1)
    wash.position.z=109
    vessel.add(wash)
    return {vehicle,field,helicopter,vessel}
}
function initOperations(){
    const models=operationsModels()
    tender=models.vehicle.clone()
    tender.visible=false
    // The runway service truck is seen close-up during the turnaround.
    const kit=new T.Group(),rubber=steel(0x1a2025),aluminium=steel(0x788792),amber=steel(0xffae25)
    for(const sign of [-1,1]){
        for(const z of [-3,1,3]){
            mesh(kit,new T.CylinderGeometry(.77,.77,.46,18),rubber,sign*1.73,.76,z).rotation.z=PI/2
            mesh(kit,new T.CylinderGeometry(.41,.41,.49,12),aluminium,sign*1.75,.76,z).rotation.z=PI/2
        }
        for(let k=0;k<6;k++)mesh(kit,new T.BoxGeometry(.14,2.28,.15),aluminium,sign*1.7,2.55,k*1.08-1.37)
        mesh(kit,new T.BoxGeometry(.12,.22,5.89),amber,sign*1.77,2,1.4)
        mesh(kit,new T.BoxGeometry(.12,1.52,.11),rubber,sign*1.74,2.55,-3.48)
        mesh(kit,new T.BoxGeometry(.09,.6,1.26),aluminium,sign*1.72,1.71,-3.19)
        mesh(kit,new T.BoxGeometry(.16,.45,.37),rubber,sign*2,2.78,-4.16)
    }
    mesh(kit,new T.BoxGeometry(1.96,.26,.53),amber,0,3.59,-3.12)
    tender.add(batch(kit))
    lamps(tender,[V(-.8,3.78,-3.12),V(.8,3.78,-3.12)],0xffad48,4)
    scene.add(tender)
    scene.add(airTraffic)
    airTraffic.visible=false
    for(const [i,b] of bases.entries()){
        const field=models.field.clone(),jet=bandit.clone(),heli=models.helicopter.clone()
        field.name=b.name+' air base'
        field.position.set(b.x,b.y,b.z)
        const trucks=Array.from({length:4},()=>models.vehicle.clone())
        field.add(jet,heli,...trucks)
        airTraffic.add(field)
        const parked=new T.Group()
        for(const part of bandit.children){
            if(!part.isMesh)continue
            const row=new T.InstancedMesh(part.geometry,part.material,8)
            for(let k=0;k<8;k++)row.setMatrixAt(k,new T.Matrix4().makeRotationY(1.25).setPosition(101,2.35,k*45-156))
            parked.add(row)
        }
        field.add(parked)
        const dish=mesh(field,new T.BoxGeometry(13,4,1),steel(0xdacfc1),109,63,-363)
        const path=new T.CatmullRomCurve3([
            V(0,2.65,375),V(0,2.65,0),V(0,2.65,-290),V(0,50,-660),V(0,350,-1460),
            V(-490,700,-2210),V(-1820,875,-1610),V(-2200,1140,530),V(-1570,970,2040),
            V(-226,540,1910),V(0,220,1320),V(0,51,706)
        ],true)
        const flash=glow(0xff7130,13)
        flash.position.set(0,0,7.6)
        jet.add(flash)
        const wheels=new T.Group()
        const metal=steel(0x474d50)
        for(const [x,z] of [[-1.82,1.8],[1.82,1.8],[0,-5.13]]){
            mesh(wheels,new T.CylinderGeometry(.11,.11,1.47,8),metal,x,-.92,z)
            mesh(wheels,new T.CylinderGeometry(.38,.38,.35,12),metal,x,-1.61,z).rotation.z=PI/2
        }
        wheels.name='Patrol gear'
        jet.add(batch(wheels))
        patrols.push({base:b,field,jet,path,flash,heli,trucks,parked,dish,offset:i*.31})
    }
    // Elliptical trade routes stay inside surveyed channels, clear of the carrier approach.
    for(const [x,z,w,d] of [[0,1000,245,1800],[18000,-2300,940,5100],[-18000,-4000,380,6450],
        [9000,19100,6900,620],[0,-17800,6900,560],[-600,7200,820,350]]){
        const model=models.vessel.clone()
        model.name='Civilian freighter'
        airTraffic.add(model)
        const path=new T.EllipseCurve(x,z,w,d,0,2*PI)
        shipping.push({model,path,length:path.getLength()})
        registerShip(model,null,true)
    }
}
function animateOperations(){
    const t=flight.time
    airTraffic.visible=true
    for(const {base,field,jet,path,flash,heli,trucks,parked,dish,offset} of patrols){
        const distance=range(field.position)
        field.visible=distance<8100
        if(!field.visible)continue
        parked.visible=distance<2350
        const reserved=flight.field?.base===base
        const u=(t/92+offset)%1
        const pos=path.getPointAt(u,jet.position),tangent=path.getTangentAt(u)
        jet.visible=!reserved||pos.y>200
        pos.y=Math.max(2.65,pos.y,terrain(pos.x+field.position.x,pos.z+field.position.z)-field.position.y+2.65)
        const turn=path.getTangentAt((u+.012)%1).cross(tangent).y
        face(jet,Math.atan2(tangent.x,-tangent.z),Math.asin(tangent.y),clamp(turn*4,-.92,.92))
        jet.getObjectByName('Patrol gear').visible=pos.y<52
        flash.material.opacity=tangent.y>.08?.91:.32
        if(jet.visible&&distance<1600&&flight.time>flight.nextPass&&jet.getWorldPosition(V()).distanceTo(player.position)<270){
            worldSound('pass',jet.getWorldPosition(V()),.62,.98)
            flight.nextPass=t+3
        }
        dish.rotation.y=t*1.35
        const a=t*.055+offset*6
        heli.position.set(-465+Math.cos(a)*548,175+Math.sin(2*a)*26,Math.sin(a)*670)
        heli.position.y=Math.max(heli.position.y,terrain(field.position.x+heli.position.x,field.position.z+heli.position.z)-field.position.y+86)
        face(heli,Math.atan2(-548*Math.sin(a),-670*Math.cos(a)),-.077,-.18)
        heli.getObjectByName('Main rotor').rotation.y=t*36
        heli.getObjectByName('Tail rotor').rotation.x=t*64
        for(const [i,truck] of trucks.entries()){
            truck.visible=distance<2450
            const track=(t*15+i*23)%1880,along=track%940,dir=track<940?1:-1
            const turn=PI*clamp((along-924)/16)
            truck.position.set(-75-dir*2.8*Math.cos(turn),.76,dir*(462-Math.min(924,along)-2.8*Math.sin(turn)))
            truck.rotation.y=(dir===1?0:PI)-turn
        }
    }
    for(const [i,{model,path,length}] of shipping.entries()){
        const u=(t*11/length+.13+i*.18)%1
        const p=path.getPointAt(u)
        model.position.set(p.x,0,p.y)
        model.visible=range(model.position)<7800
        if(!model.visible)continue
        const dir=path.getTangentAt(u)
        model.rotation.set(.009*Math.cos(t+i),-Math.atan2(dir.x,-dir.y),.021*Math.sin(t*.65+i),'YXZ')
    }
}

function resetWarship(e){
    e.jamUntil=0
    e.obj.getObjectByName('Wake').visible=true
    for(const g of e.guns)g.visible=true
    const hp=e.type==='carrier'?415:e.type==='sub'?155:210
    Object.assign(e,{health:hp,max:hp,sink:0,breach:0,flood:0,list:0,magazine:e.type!=='sub',leakPoint:null,side:1,dived:false,cooldown:e.delay})
    e.vel.set(0,0,0)
}
function launchFragment(obj,velocity){
    scene.add(obj)
    wreckage.push({obj,velocity,spin:V().randomDirection(),age:0,smokeTime:.49+Math.random()*.4,soot:1.81,heat:.27})
}
function shipSystems(e,point,part,power){
    const local=e.obj.worldToLocal(point.clone())
    local.y+=16
    const gun=e.guns.find(g=>g.visible&&(part===g||Math.abs(g.position.z-local.z)<6&&Math.abs(local.x)<4.3&&local.y>=6.9))
    if(gun){
        const chunk=gun.clone()
        gun.getWorldPosition(chunk.position)
        gun.getWorldQuaternion(chunk.quaternion)
        gun.visible=false
        launchFragment(chunk,V(Math.sign(local.x||1)*13,26,-7))
        blast(point,'impact')
        return gun.name+' out'
    }
    if(!e.type&&e.magazine&&local.z>-42&&local.z<-28&&local.y>3){
        e.magazine=false
        const p=e.obj.localToWorld(V(0,-7,-35))
        blast(p,'secondary',null,.18)
        blast(p.clone().add(V(0,5,0)),'secondary',null,.46)
        hit(e,56,p)
        return 'Magazine hit'
    }
    if(local.y<4.35||power>70&&local.y<7){
        e.breach=clamp(e.breach+power/154,.08,1)
        e.leakPoint=local.clone().sub(V(0,16,0))
        e.side=Math.sign(local.x)||1
        return 'Flooding'
    }
    return (e.name||'Destroyer')+' hit'
}
function updateFlooding(e,dt){
    if(!e.breach)return
    e.flood=clamp(e.flood+e.breach*dt/18)
    e.list=-e.side*.32*e.flood
    e.obj.rotation.z=e.list
    e.obj.position.y=16-3*e.flood
    if(Math.random()<dt*9){
        const p=e.obj.localToWorld(e.leakPoint.clone())
        p.y=Math.max(1,p.y)
        particle(p,V(e.side*3,9+Math.random()*6,1),.85,4.3,0xbcd7e2,true,true)
    }
    if(e.flood>=1)hit(e,e.health,e.obj.localToWorld(e.leakPoint.clone()).setY(2))
}
function releasePanel(obj,sign,velocity){
    const source=obj.children.filter(m=>m.userData.wing===sign&&m.visible)
    if(!source.length)return
    const section=new T.Group()
    const axis=V(sign*4,0,2)
    for(const m of source){
        const clone=m.clone()
        clone.position.sub(axis)
        section.add(clone)
        m.visible=false
    }
    section.scale.copy(obj.scale)
    section.quaternion.copy(obj.quaternion)
    section.position.copy(obj.localToWorld(axis))
    const speed=V(sign*27,9,11).applyQuaternion(obj.quaternion).addScaledVector(velocity,.85)
    launchFragment(section,speed)
    for(const t of trails)if(t.obj===obj&&Math.sign(t.local.x)===sign)t.l.visible=false
}
function markAircraft(e,damage,point){
    const zone=subsystemHit(e.obj,e.spec,e.systems,damage,point)
    if(!zone)return
    if(zone==='port'||zone==='starboard'){
        e.wing=zone==='port'?-1:1
        releasePanel(e.obj,e.wing,e.vel)
        e.speed*=.78
    }else if(zone==='left'||zone==='right'){
        e.fire=true
        e.speed*=.7
    }else if(zone==='hydraulics')e.hydraulic=true
    else e.leaking=true
    blast(point,'impact',e.vel)
}
function usableStores(){
    return player.getObjectByName('Ordnance').children.filter(m=>
        !lostWing(flight,Math.sign(m.position.x))||Math.abs(m.position.x)<activeJet.span*.32)
}
function resetDamage(){
    Object.assign(flight,{systems:newSystems(),wing:0,fuel:100,ejectHold:0,ejected:false,leaking:false,fire:false,hydraulic:false})
    for(const m of player.children)if(m.userData.wing)m.visible=true
    for(const e of exhausts)e.nav.visible=true
    if(rescue)rescue.visible=false
}
function airframeDamage(dt){
    const f=flight,pos=player.position
    f.fuel=Math.max(0,f.fuel-dt*((f.boost?.21:.032)+(f.leaking?(f.boost?2.75:.78):0)))
    if(f.leaking&&Math.random()<dt*17){
        const p=V((f.wing||-1)*activeJet.span*.18,0,3).applyQuaternion(player.quaternion).add(pos)
        particle(p,ahead.clone().multiplyScalar(24),.78,2.4,0xd5e1e3,true)
    }
    if(f.fire){
        const [x,y,z]=activeJet.jet
        for(let i=0;i<2;i++)if(deadEngine(f,i))
            exhaustSmoke(exhausts[i],V(i?x:-x,y,z).applyQuaternion(player.quaternion).add(pos),2.7)
    }
    f.ejectHold=mayEject()&&keys.has('KeyJ')?f.ejectHold+dt:0
    if(f.ejectHold>=1)eject()
}
let rescue
function pilotHarness(){
    const person=new T.Group(),suit=steel(0x434e38,.12),visor=steel(0x142434,.68,.21)
    const strap=steel(0x222a27),helmet=steel(0xe1e2d8),vest=steel(0xd4762a)
    const round=(x,y,z,w,h,d,m)=>mesh(person,new T.SphereGeometry(1,14,10).scale(w,h,d),m,x,y,z)
    function limb(a,b,r,m){
        const part=mesh(person,new T.CylinderGeometry(r,r*.94,a.distanceTo(b),9),m)
        part.position.lerpVectors(a,b,.5)
        part.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize())
    }
    round(0,0,0,.275,.42,.18,suit)
    round(0,-.29,0,.242,.17,.195,strap)
    round(0,.49,0,.176,.196,.179,helmet)
    round(0,.51,-.115,.171,.109,.114,visor)
    mesh(person,new T.BoxGeometry(.41,.61,.19),strap,0,0,.16)
    for(const s of [-1,1]){
        const hand=V(.39*s,.71,-.12),elbow=V(.44*s,.36,-.14)
        const knee=V(.19*s,-.64,-.31),foot=V(.21*s,-1.09,-.23)
        limb(V(.2*s,.18,0),elbow,.104,suit)
        limb(elbow,hand,.086,suit)
        round(hand.x,hand.y,hand.z,.078,.104,.098,strap)
        limb(V(.135*s,-.29,0),knee,.132,suit)
        limb(knee,foot,.099,suit)
        round(foot.x,foot.y,foot.z-.047,.11,.092,.18,strap)
        limb(V(.167*s,.29,-.11),V(.13*s,-.11,-.16),.081,vest)
        limb(V(.12*s,-.19,.263),V(.19*s,.32,.15),.035,vest)
        limb(V(.19*s,.26,0),V(.44*s,1.15,-.07),.023,strap)
    }
    return batch(person)
}
function eject(){
    const f=flight
    if(!rescue){
        rescue=new T.Group()
        const chute=new T.Group(),fabric=steel(0xfb6423,.01,.95,{side:T.DoubleSide})
        const strip=steel(0xeee7cf,.01,.95,{side:T.DoubleSide})
        for(let i=0;i<16;i++){
            const a=PI*i/8
            const panel=new T.SphereGeometry(5.2,6,10,a,PI/8,.085,1.305)
            const xyz=panel.attributes.position
            for(let j=0;j<xyz.count;j++){
                const r=1+.023*Math.sin(PI*(j%7)/6)
                xyz.setXYZ(j,xyz.getX(j)*r,xyz.getY(j)*r,xyz.getZ(j)*r)
            }
            panel.computeVertexNormals()
            mesh(chute,panel,i%4<2?fabric:strip,0,6.3,0)
            const end=V(-5.11*Math.cos(a),7.23,5.11*Math.sin(a)),start=V(end.x<0?-.44:.44,1.15,-.07)
            const cord=mesh(chute,new T.CylinderGeometry(.012,.012,end.distanceTo(start),4),strip)
            cord.quaternion.setFromUnitVectors(V(0,1,0),end.clone().sub(start).normalize())
            cord.position.lerpVectors(start,end,.5)
        }
        rescue.add(batch(chute))
        rescue.add(pilotHarness())
        scene.add(rescue)
    }
    endFilm()
    rescue.position.copy(player.position)
    rescue.rotation.set(0,-f.heading,0,'YXZ')
    rescue.visible=true
    rescue.children[0].scale.setScalar(.001)
    damage(100,'Ejected   /   Rescue helicopter inbound')
    beginPickup()
}
function damageReadout(s,pad,top,touch){
    const f=flight
    if(f.phase!=='combat')return
    const warnings=[]
    if(f.fire)warnings.push(activeJet.jet[0]&&remainingPower(f)>0?(deadEngine(f,0)?'L ENGINE OUT':'R ENGINE OUT'):'ENGINE OUT')
    if(f.wing)warnings.push('WING')
    if(f.hydraulic)warnings.push('HYD')
    if(f.leaking)warnings.push('LEAK')
    if(f.hp<=35&&!warnings.length)warnings.push('CRITICAL')
    if(warnings.length&&!touch){
        const info=warnings.join('  /  ')+(mayEject()?'    J EJECT':'')
        const font=clamp(14*s,12,19),y=top+76*s
        ctx.font='600 '+font+'px Bahnschrift,Arial'
        const w=ctx.measureText(info).width+16
        plate(pad-4,y-font,w,2*font,f.fire?'#922216e6':'#0a172bd9')
        text(info,pad+3,y,font,f.fire?snow:hot,'left')
    }
    if(f.ejectHold>0){
        plate(W*.5-91,H*.66,182,6,'#231710')
        plate(W*.5-91,H*.66,182*f.ejectHold,6,hot)
    }
}

// Render a second view of the current simulation. Camera changes never transfer flight controls.
const film={rocket:null,point:null,age:0,full:false,life:0}
const filmCamera=new T.PerspectiveCamera(41,1.9,.09,70000)
let cameraMissile
function buildCameraMissile(){
    const rocket=new T.Group()
    const shell=steel(0xe7e6dc,.24,.47),gunmetal=steel(0x212c38),stripe=steel(0xf27629)
    function body(r1,r2,len,z,m){
        mesh(rocket,new T.CylinderGeometry(r1,r2,len,24),m,0,0,z).rotation.x=-PI/2
    }
    body(.144,.154,3.1,0,shell)
    body(.042,.144,.55,-1.825,gunmetal)
    body(.153,.141,.25,1.67,gunmetal)
    for(const z of [-1.36,.97,1.13])body(.155,.157,.065,z,stripe)
    for(let i=0;i<4;i++){
        const a=(i+.5)*PI/2
        for(const z of [-.44,1.24]){
            const fin=mesh(rocket,new T.BoxGeometry(.026,.48,z<0?.23:.41),z<0?gunmetal:shell,.308*Math.sin(a),.308*Math.cos(a),z)
            fin.rotation.set(.33,0,-a,'ZXY')
        }
    }
    batch(rocket)
    mesh(rocket,new T.ConeGeometry(.144,1.44,18),new T.MeshBasicMaterial({color:0xffe799,toneMapped:false}),0,0,2.49).rotation.x=PI/2
    const fire=glow(0xff872d,3.7)
    fire.position.z=1.93
    rocket.add(fire)
    rocket.visible=false
    scene.add(rocket)
    return rocket
}
function endFilm(){
    document.body.removeAttribute('data-film')
    Object.assign(film,{rocket:null,point:null,age:0,life:0,full:false})
    $('filmBtn').hidden=true
}
function followMissile(rocket){
    if(filmMode==='off'||flight.phase!=='combat'||film.rocket)return
    Object.assign(film,{rocket,point:null,age:0,life:rocket.life,label:activeJet.weapon.toUpperCase()})
}
function filmImpact(point,e,destroyed,rocket){
    if(filmMode==='off'||flight.phase!=='combat'||!e||rocket&&film.rocket!==rocket)return
    if(!destroyed&&film.point)return
    const ship=!!e.ship
    const origin=ship?e.obj.position.clone():point.clone()
    const axis=ship?forward(-e.obj.rotation.y):e.vel.clone().normalize()
    Object.assign(film,{rocket:null,point:origin,age:0,axis,ship,destroyed,life:destroyed?(ship?4.6:2.55):1.45,
        label:destroyed?(ship?(e.name||'Destroyer').toUpperCase()+' SUNK':'AIRCRAFT DOWN'):'WEAPON IMPACT',
        carry:e.vel.clone().multiplyScalar(destroyed?.38:.8)})
}
function unsafeCamera(){
    if(flight.phase!=='combat'||flight.flash>0||flight.fire)return true
    const look=player.position.clone().addScaledVector(ahead,Math.max(120,flight.speed*1.35))
    return look.y<terrain(look.x,look.z)+66||rockets.some(r=>!r.victim&&!r.decoy)
}
function toggleFilm(){
    if(filmMode==='off'||!film.life)return
    if(!film.full&&unsafeCamera()){announce('Stay on flight controls',1.1);return}
    film.full=!film.full
    document.body.toggleAttribute('data-film',film.full)
    keys.clear()
    stick.active=false
}
$('filmBtn').onclick=()=>{toggleFilm();$('filmBtn').blur()}
function updateFilm(dt){
    if(!film.life)return
    film.age+=dt
    if(film.full&&unsafeCamera())film.full=false
    if(film.age>film.life||flight.phase!=='combat'||film.rocket&&!enemies.includes(film.rocket.victim))endFilm()
}
function placeCamera(){
    const c=filmCamera,t=film.age,r=film.rocket
    if(r){
        const p=r.obj.position,dir=r.dir
        const right=V().crossVectors(dir,V(0,1,0)).normalize()
        const up=V().crossVectors(right,dir).normalize()
        cameraMissile.position.copy(p)
        cameraMissile.quaternion.setFromUnitVectors(V(0,0,-1),dir)
        cameraMissile.rotateZ(t*1.4)
        const dist=p.distanceTo(r.victim.obj.position)
        c.position.copy(p).addScaledVector(dir,-6.4).addScaledVector(up,1.36).addScaledVector(right,2.21)
        c.position.y=Math.max(3,c.position.y)
        c.lookAt(p.clone().addScaledVector(dir,4.5).addScaledVector(up,.19))
        c.fov=39+clamp(1-dist/435)*11
        film.detail=r.drone?r.bursts+' BURSTS':r.wet?'SONAR':Math.round(dist)+' M'
    }else{
        const p=film.point.clone().addScaledVector(film.carry,1-Math.exp(-t))
        const ship=film.ship
        p.y+=ship?3+Math.min(37,t*10):8*t
        const axis=film.axis.clone().setY(0).normalize()
        const angle=(ship?1.08:2.37)-t*(ship?.175:.52)
        const radius=(ship?199:125)+t*(ship?14:23)
        c.position.copy(p).addScaledVector(axis.applyAxisAngle(V(0,1,0),angle),radius)
        c.position.y=Math.max(p.y+(ship?35:13)+t*7,terrain(c.position.x,c.position.z)+17)
        c.lookAt(p)
        c.fov=ship?37:46
        film.detail=ship?'SURFACE':'AIR'
    }
    c.updateProjectionMatrix()
}
function renderFilm(){
    const btn=$('filmBtn')
    document.body.toggleAttribute('data-film',film.full)
    if(!film.life||mode!=='air'||flight.phase!=='combat'){btn.hidden=true;return}
    const full=film.full,compact=W<760||H<510,portrait=A<1
    const width=full?W:Math.round(portrait?Math.min(W*.5,260):Math.min(W*.265,H*.438))
    const height=full?Math.round(H*(portrait?.64:.83)):Math.round(width/1.93)
    const x=full?0:portrait?Math.round(W*.04):W-width-Math.round(W*.038)
    const y=full?Math.floor((H-height)/2):portrait?Math.round(H*.26):Math.round(H*(compact?.22:.18))
    const manual=filmMode==='manual'&&!full
    const label=full?(touchScreen?'RETURN':'V   RETURN'):touchScreen?'EXPAND':'V   EXPAND'
    if(!full&&compact&&height<66&&!manual){btn.hidden=true;return}
    btn.hidden=false
    btn.setAttribute('aria-label',full?'Return to flight view':'Expand action camera')
    const bw=full||manual?112:width,bh=full||manual?36:height
    const bx=full?W-bw-10:x+width-bw,by=full?Math.max(4,y-39):y
    Object.assign(btn.style,{left:bx+'px',top:by+'px',width:bw+'px',height:bh+'px',cursor:full?'zoom-out':'zoom-in'})
    ctx.save()
    ctx.textBaseline='middle'
    if(manual){
        plate(bx,by,bw,bh,'#06182bd9')
        text(touchScreen?'ACTION CAM':'V   ACTION CAM',bx+bw/2,by+18,12,ice)
        ctx.restore()
        return
    }
    cameraMissile??=buildCameraMissile()
    filmCamera.aspect=width/height
    placeCamera()
    const rocket=film.rocket?.obj
    if(rocket){
        rocket.visible=false
        cameraMissile.visible=!film.rocket.model
    }
    // The primary sea reflection belongs to the pilot's view.
    const old=reflectMatrix.clone()
    reflectMatrix.multiplyScalar(0)
    renderer.setScissorTest(true)
    renderer.setScissor(x,H-y-height,width,height)
    renderer.setViewport(x,H-y-height,width,height)
    renderer.shadowMap.autoUpdate=false
    renderer.render(scene,filmCamera)
    renderer.shadowMap.autoUpdate=true
    renderer.setScissorTest(false)
    renderer.setViewport(0,0,W,H)
    reflectMatrix.copy(old)
    cameraMissile.visible=false
    if(rocket)rocket.visible=true
    if(full){
        ctx.clearRect(0,0,W,H)
        plate(0,0,W,y,'#030910')
        plate(0,y+height,W,H-y-height,'#030910')
        $('transmission').hidden=true
        text('ACTION CAM   /   0.35Ã—',16,by+18,13,ice,'left')
        text(label,bx+bw/2,by+18,13,hot)
    }else{
        ctx.strokeStyle='#aad9edac'
        ctx.strokeRect(x,y,width,height)
        plate(x,y,width,22,'#041425cb')
        text(label,x+width-9,y+12,12,ice,'right')
        plate(x+8,y+8,6,6,hot)
        text('LIVE',x+20,y+12,12,snow,'left')
    }
    const bar=full?34:23,sz=full?16:12,baseline=full?y+height+Math.min(23,y*.52):y+height-bar*.5
    if(!full)plate(x,y+height-bar,width,bar,'#041425dc')
    text(film.label,x+10,baseline,sz,snow,'left')
    if(width>205||film.rocket)text(film.detail,x+width-10,baseline,sz,'#ffc192','right')
    ctx.restore()
}

// Trace the incoming line in the airframe's pose. The fallback is a proximity burst.
const jetTrace=new T.Raycaster()
function aircraftImpact(obj,spec,from,dir){
    obj.updateWorldMatrix(true,true)
    jetTrace.set(from,dir)
    jetTrace.far=from.distanceTo(obj.position)+spec.length*obj.scale.x
    const contacts=jetTrace.intersectObjects(obj.children.filter(m=>m.isMesh&&m.visible),false)
    if(contacts.length)return contacts[0].point
    const near=jetTrace.ray.closestPointToPoint(obj.position,V())
    const delta=near.sub(obj.position)
    if(delta.lengthSq()<.04)delta.copy(dir).negate()
    return delta.setLength(Math.min(spec.span*.31*obj.scale.x,Math.max(2,delta.length()))).add(obj.position)
}
function newSystems(){
    return {port:0,starboard:0,left:0,right:0,hydraulics:0,tank:0,hull:0}
}
function damageZone(spec,local){
    const x=Math.abs(local.x),sign=local.x<0?-1:1
    const [offset,,nozzle]=spec.jet
    if(x>spec.span*.2)return sign<0?'port':'starboard'
    if(local.z>nozzle*.44&&x<offset+1.02&&local.y<spec.jet[1]+.99)return offset&&sign>0?'right':'left'
    if(local.z>spec.length*.111)return 'hydraulics'
    if(local.z>-spec.length*.124)return 'tank'
    return 'hull'
}
function subsystemHit(obj,spec,systems,power,point){
    const local=obj.worldToLocal(point.clone())
    const zone=damageZone(spec,local)
    const was=systems[zone]
    systems[zone]+=power
    const limit=zone==='tank'?12:zone==='hydraulics'?16:zone==='left'||zone==='right'?21:zone==='hull'?Infinity:26
    if(was>=limit||systems[zone]<limit)return null
    return zone
}
function playerHit(power,point){
    const f=flight
    const zone=subsystemHit(player,activeJet,f.systems,power,point)
    if(!zone)return
    let label
    if(zone==='port'||zone==='starboard'){
        const s=zone==='port'?-1:1
        f.wing=s
        releasePanel(player,s,ahead.clone().multiplyScalar(f.speed))
        exhausts[s>0?1:0].nav.visible=false
        setAmmo(f.missiles)
        label=zone+' wing lost'
    }else if(zone==='left'||zone==='right'){
        f.fire=true
        label=(activeJet.jet[0]?zone+' ':'')+'engine out'
        sfx('impact',.7,.68)
    }else if(zone==='hydraulics'){
        f.hydraulic=true
        label='Hydraulic pressure lost'
    }else{
        f.leaking=true
        label='Fuel leak'
    }
    announce(label,2.6)
    f.shake=.28
}
function lostWing(f,sign){return f.systems?.[sign<0?'port':'starboard']>=26}
function deadEngine(f,i){return f.systems?.[i?'right':'left']>=21}
function remainingPower(f){
    const count=activeJet.jet[0]?2:1
    return 1-(Number(deadEngine(f,0))+Number(deadEngine(f,1)))/count
}
function mayEject(){
    const f=flight
    return f.phase==='combat'&&(f.hp<=35||f.fire||!!f.wing||f.adventure&&!quest())
}
function boom(){
    const f=flight
    f.sonic=true
    f.shock=.74
    f.boomCount++
    sfx('thunder',.81,1.54)
    tone(390,46,.39,.5,true)
    tone(263,40,.46,.31,true,.083)
    if(!reduced)f.shake=Math.max(f.shake,.16)
    if(!reduced)for(let i=0;i<25;i++){
        const angle=2*PI*i/25
        const v=V(Math.cos(angle),Math.sin(angle),0).applyQuaternion(player.quaternion)
        const p=player.position.clone().addScaledVector(v,1.7)
        particle(p,v.multiplyScalar(27).addScaledVector(ahead,f.speed*.8),.36,2.3,0xc5dfed,true)
    }
}
// Arcade response is deliberately gentler than unscaled accelerations at combat speeds.
function flyJet(dt,turn,pitch,boost,brake,pilot,yaw){
    const f=flight,pos=player.position,assisted=!!pilot||f.returning
    const thrust=remainingPower(f),factor=assisted?1:.51+.49*thrust
    const lostLeft=lostWing(f,-1),lostRight=lostWing(f,1)
    const spanLoss=Number(lostLeft)+Number(lostRight)
    const skew=Number(lostRight)-Number(lostLeft)
    const oldPitch=f.pitch,oldHeading=f.heading
    const response=assisted?1:activeJet.turn*(1-.19*spanLoss)*(f.hydraulic?.59:1)
    const rough=weather.wind*(.16+.84*weather.rain)+.16*clamp(1-(pos.y-terrain(pos.x,pos.z))/280)
    const t=f.time
    const gust=assisted?0:rough*(Math.sin(2.61*t+pos.z*.004)+.5*Math.cos(6.11*t+pos.x*.002))
    f.boost=boost&&thrust===1&&f.fuel>0
    const boostSpeed=activeJet.speed*(f.adventure?(voyage.done&2?480:400)/341:1)
    const cruise=pilot?(pilot.speed??(pilot.slow?163:pilot.enemy?219:291)):197
    const drag=assisted?0:Math.max(0,Math.sin(f.pitch))*41+Math.abs(f.bank)*7
    const speed=Math.max(44,(brake?62:f.boost?boostSpeed:cruise)*factor-drag*(f.boost?.25:1))
    f.speed=smooth(f.speed,speed,.975,dt)
    // Load factor raises stall speed. Restore lift only beyond the recovery margin.
    const threshold=68+spanLoss*7+Math.abs(f.bank)*10+Math.max(0,f.pitch)*23
    if(!assisted&&!f.stall&&f.speed<threshold&&f.time-f.combatStart>2){
        f.stall=true
        f.stallTime=0
        tone(520,240,.44,.18)
    }
    if(f.stall){
        f.stallTime+=dt
        if(assisted||f.speed>threshold+13&&f.pitch<.14)f.stall=false
    }
    const drift=assisted?0:skew*.105+(Number(deadEngine(f,0))-Number(deadEngine(f,1)))*(activeJet.jet[0]?.066:0)
    f.bank=smooth(f.bank,turn*1.17+drift+gust*.069,5.75*response,dt)
    f.heading+=(f.bank*.916+yaw*.42)*dt*response*clamp(1.22-f.speed*.0014,.69,1.14)
    if(pos.y>=3620)pitch=Math.min(pitch,-.58)
    f.pitch=clamp(f.pitch+(pitch*.784*response+gust*.036)*dt,-1.2,1.19)
    if(Math.abs(pitch)<.017)f.pitch=smooth(f.pitch,0,.49,dt)
    if(f.stall){
        f.pitch=smooth(f.pitch,-.41,1.5,dt)
        f.bank+=.31*Math.sin(f.stallTime*4.7)*dt
        f.speed+=Math.max(0,-Math.sin(f.pitch))*17*dt
    }
    const acceleration=f.speed/(Math.max(.0001,dt)*9.81)
    const lateral=(f.heading-oldHeading)*Math.cos(f.pitch)*acceleration
    const vertical=1+(f.pitch-oldPitch)*acceleration
    f.load=smooth(f.load,clamp(Math.hypot(lateral,vertical)*.25+.75,1,11),4,dt)
    f.grey=smooth(f.grey,assisted||reduced?0:clamp((f.load-5.5)*.16),f.load>5.5?1.32:2.4,dt)
    f.mach=f.speed/(340-.0039*pos.y)
    if(f.mach>=1&&!f.sonic)boom()
    if(f.mach<.94)f.sonic=false
    f.shock=Math.max(0,f.shock-dt)
    face(player,f.heading,f.pitch,f.bank)
    ahead.copy(forward(f.heading,f.pitch))
    side.set(1,0,0).applyQuaternion(player.quaternion)
    pos.addScaledVector(ahead,dt*f.speed)
    if(f.stall)pos.y-=dt*17
    pos.y+=3*gust*dt
}
function loadHUD(s,top,edge,small){
    const f=flight
    if(f.phase!=='combat')return
    if(f.grey>.015){
        const g=ctx.createRadialGradient(W*.5,H*.5,H*.13,W*.5,H*.5,Math.max(W,H)*.53)
        g.addColorStop(0,'#03071000')
        g.addColorStop(1,'rgba(3,7,16,'+f.grey*.92+')')
        plate(0,0,W,H,g)
    }
    if(!small){
        const msg='M '+(f.mach||0).toFixed(2)+'    '+f.load.toFixed(1)+' G    FUEL '+Math.ceil(f.fuel)+'%'
        text(msg,edge,top+58*s,12*s,f.load>6||f.fuel<20?hot:ice,'right')
    }
}

// All pattern distances are relative to the touchdown point, positive on final.
const runwayNumber=b=>b===bases[1]?'36':'18'
function landFromMap(){
    const b=baseAt(plotted)
    if(!b)return
    depart()
    requestRunway(b)
}
function flightButtons(){
    const f=flight,flying=f.phase==='combat',approach=['pattern','final'].includes(f.phase)
    $('baseBtn').hidden=!(approach||flying&&f.adventure&&!f.encounter)
    const landLabel=approach?'Cancel':'Land'
    if($('baseBtn').textContent!==landLabel)$('baseBtn').textContent=landLabel
    $('ordersBtn').hidden=!flying||f.adventure
    $('signalBtn').hidden=f.phase!=='rescue'||f.pickup.signalled||f.pickup.stage==='Hoist'
    $('ejectBtn').hidden=!mayEject()
    $('fieldLaunch').hidden=f.phase!=='service'||f.field.service<6
}
function requestRunway(base,manual=false){
    const f=flight
    if(!f.adventure||f.phase!=='combat')return
    if(f.encounter||f.scan||delivery.visible){announce('Complete the objective first');return}
    const b=base||baseAt(waypoint)||bases.reduce((a,b)=>range(a)<range(b)?a:b)
    const dir=runwayNumber(b)==='36'?-1:1
    endFilm()
    radioStop()
    $('transmission').hidden=true
    f.field={base:b,dir,touchZ:b.z-dir*364,heading:dir>0?PI:0,deck:b.y+2.9,service:0,guide:f.guide}
    f.guide=false
    f.assist=!manual
    f.boost=false
    f.stall=false
    f.gear=manual
    f.lock=0
    f.bank=clamp(f.bank,-.68,.68)
    f.noteTime=0
    phase(manual?'final':'pattern')
    if(manual)sfx('latch',.49,.8)
}
function leaveRunway(departing){
    const f=flight,field=f.field
    if(!field)return
    if(baseAt(waypoint)===field.base)waypoint=null
    f.field=null
    tender.visible=false
    f.assist=f.gear=f.boost=false
    f.guide=field.guide&&!!destination()
    f.saveIn=2
    phase('combat')
    $('fieldLaunch').hidden=true
    if(departing)checkpoint()
    announce(departing?'Service complete    /    Airborne':'Landing cancelled',2)
}
function fieldControls(code){
    const f=flight
    if(f.phase==='service'&&['Space','Enter','ShiftLeft','ShiftRight'].includes(code))departRunway()
    if(!['pattern','final'].includes(f.phase))return
    if(code==='KeyB'){leaveRunway(false);return}
    if(code==='KeyH'){
        f.assist=!f.assist
        if(f.assist&&f.phase==='final')f.gear=true
        stick.active=false
        chime()
    }
    if(code==='KeyG'){
        f.assist=false
        f.gear=!f.gear
        sfx('latch',.48,f.gear?.75:1.1)
    }
}
function departRunway(){
    if(mode!=='air'||flight.phase!=='service'||flight.field.service<6)return
    $('fieldLaunch').hidden=true
    phase('runup')
    flight.boost=true
    tender.visible=false
    sfx('launch',.52,.8)
}
let tender
function runwayFlight(dt,turn,pitch,brake,boost){
    const f=flight,a=f.field,b=a.base,p=player.position
    const d=(a.touchZ-p.z)*a.dir,dx=b.x-p.x
    if(f.phase==='pattern'||f.phase==='final'){
        if(f.phase==='pattern'&&d>1320&&d<2190&&Math.abs(dx)<330&&p.y<a.deck+Math.min(720,d*.36)){
            phase('final')
            if(f.assist){f.gear=true;sfx('latch',.52,.75)}
        }
        const final=f.phase==='final'
        const distance=Math.hypot(dx,d-1950)
        let speed=final?clamp(77+(d-540)*.071,77,151):clamp(distance*.19,132,315)
        if(f.assist){
            const along=final?clamp(d*.24,60,350):d-1950
            const desired=Math.atan2(dx,-along*a.dir)
            const rate=clamp(angle(desired-f.heading)*2.25,-1.01,1.01)
            f.bank=smooth(f.bank,rate*1.04,4,dt)
            f.heading+=rate*dt
            let aim
            if(final){
                const slope=.074
                const glideHeight=a.deck+Math.max(0,d)*slope+Math.max(0,d-860)*.154
                aim=-Math.atan(slope+(d>860?.154:0))+clamp((glideHeight-p.y)/clamp(d*.28,70,425),-.57,.45)
                if(Math.abs(dx)>36&&d<400)aim=.44
            }else{
                let height=a.deck+367+clamp((distance-700)*.35,0,930)
                for(let i=1;i<=7;i++){
                    const next=forward(f.heading).multiplyScalar(i*305).add(p)
                    height=Math.max(height,terrain(next.x,next.z)+198)
                }
                aim=clamp(Math.atan2(height-p.y,Math.max(305,distance*.32)),-.78,.89)
                if(p.y<terrain(p.x,p.z)+114)aim=.78
            }
            f.pitch=smooth(f.pitch,aim,final?5.4:3.5,dt)
        }else{
            const trim=final?-.074:0
            f.bank=smooth(f.bank,turn*(final?.56:1.1),5,dt)
            f.heading+=(f.bank*(final?.62:.96)+(Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))*.16)*dt
            f.pitch=smooth(f.pitch,trim+pitch*(final?.34:.83),4,dt)
            speed=brake?60:boost?164:final?78:184
        }
        f.speed=smooth(f.speed,speed,1.36,dt)
        ahead.copy(forward(f.heading,f.pitch))
        p.addScaledVector(ahead,f.speed*dt)
        const z=(p.z-b.z)*a.dir
        if(shipCollision(f.speed*dt))return
        if(Math.abs(z)<562&&Math.abs(p.x-b.x)<27&&p.y<=a.deck){
            const vertical=-ahead.y*f.speed
            if(!f.gear||vertical>10.5||f.speed<55||f.speed>99||Math.abs(angle(f.heading-a.heading))>.19||Math.abs(f.bank)>.24){
                damage(100,!f.gear?'Gear up on touchdown':'Hard runway landing')
                return
            }
            phase('rollout')
            f.bank=f.pitch=0
            f.heading=a.heading
            ahead.set(0,0,a.dir)
            f.shake=.12
            p.y=a.deck
            sfx('latch',.85,.57)
            for(const s of [-1,1])particle(p.clone().add(V(s*2,-1.55,0)),V(0,1,0),1.3,3.5,0xe2e2da,true)
        }else if(p.y<=terrain(p.x,p.z)+1.45){damage(100,'Terrain impact');return}
        else if(final&&(z>5||d<350&&Math.abs(dx)>36)){
            f.pitch=.53
            f.gear=false
            f.assist=true
            f.goArounds++
            phase('pattern')
            radio('waveoff')
        }
    }else if(f.phase==='rollout'){
        f.speed=Math.max(0,f.speed-11*dt)
        p.z+=a.dir*f.speed*dt
        p.x=smooth(p.x,b.x,1.3,dt)
        if(Math.abs(p.z-b.z)>565){damage(100,'Runway overrun');return}
        if(!f.speed){
            phase('service')
            a.fuel=f.fuel;a.health=f.hp
            tender.visible=true
            tender.rotation.y=PI/2
            tender.position.set(p.x+39,b.y+.7,p.z)
        }
    }else if(f.phase==='service'){
        a.service=Math.min(6,a.service+dt)
        const k=clamp((a.service-1)/4)
        tender.position.x=p.x+14+25*(1-clamp(a.service/1.6)+clamp((a.service-5)/1.0))
        f.fuel=a.fuel+(100-a.fuel)*k
        f.hp=a.health+(100-a.health)*k
        if(k===1&&!a.ready){
            a.ready=true
            resetDamage()
            setAmmo(activeJet.ammo)
            for(const t of trails)if(t.obj===player)t.l.visible=true
            Object.assign(f,{heat:0,cool:0,reload:0,flares:0,overheat:false,load:1,grey:0})
            chime()
        }
    }else if(f.phase==='runup'){
        f.speed=Math.min(205,f.speed+dt*18)
        if(f.speed>89)f.pitch=smooth(f.pitch,.49,2.65,dt)
        ahead.copy(forward(f.heading,f.pitch))
        p.addScaledVector(ahead,dt*f.speed)
        if(p.y>a.deck+25)f.gear=false
        if(p.y>a.deck+480)leaveRunway(true)
    }
    face(player,f.heading,f.pitch,f.bank)
    side.set(1,0,0).applyQuaternion(player.quaternion)
}
function runwayHUD(){
    const f=flight,a=f.field,b=a.base,p=player.position
    const final=f.phase==='final',d=(a.touchZ-p.z)*a.dir,service=f.phase==='service'
    const goal=V(b.x,final?a.deck:a.deck+367,final?a.touchZ:a.touchZ-1950*a.dir)
    const w=Math.min(430,W-52),x=W/2,y=H*(W<650?.19:.1),left=x-w/2
    ctx.clearRect(0,0,W,H)
    ctx.save()
    ctx.textBaseline='middle'
    plate(left,y-26,w,82,'#041426d9')
    plate(left,y-26,3,82,hot)
    const title={pattern:'APPROACH',final:'FINAL',rollout:'BRAKING',service:a.service<6?'SERVICING':'READY',runup:'TAKEOFF'}
    text(b.name.toUpperCase()+'   /   '+runwayNumber(b)+'    Â·    '+title[f.phase],x,y-7,W<440?14:16,snow)
    const status=service?'FUEL '+Math.round(f.fuel)+'%    HULL '+Math.round(f.hp)+'%    '+f.missiles+' / '+activeJet.ammo+' STORES':
        Math.round(f.speed*3.6)+' KM/H     '+Math.round(p.y-a.deck)+' M     '+(f.gear?'GEAR DOWN':'GEAR UP')
    text(status,x,y+18,13,ice)
    if(service){
        plate(left+18,y+37,w-36,5,'#446072')
        plate(left+18,y+37,(w-36)*a.service/6,5,green)
    }else if(final||f.phase==='pattern'){
        const point=project(goal),h=angle(Math.atan2(goal.x-p.x,p.z-goal.z)-f.heading)
        let u=point.x,v=point.y
        if(point.behind||u<26||u>W-26||v<0||v>H-60){
            u=x+clamp(h,-1,1)*W*.3
            v=H*.48
        }
        if(v>y+82){
            circle(u,v,15,green,2)
            text(km(range(goal)).toUpperCase(),u,v-28,14,snow)
        }
        const error=p.y-a.deck-.074*d-Math.max(0,d-860)*.154
        const cue=final?(Math.abs(p.x-b.x)>12?p.x>b.x?'LEFT':'RIGHT':error>6?'HIGH':error<-6?'LOW':'ON PATH'):'JOIN FINAL'
        text(cue+'    /    '+(f.assist?'GUIDED':'MANUAL')+(touchScreen?'':'    H   SWITCH     G   GEAR'),x,y+40,12,green)
    }
    ctx.restore()
}

// The extra group is only allocated on the first Fleet Battle launch.
const navy=[],torpedoes=[],orders=['Intercept','Cover','Focus fire']
let torpedoModel
function prepareArmada(){
    if(navy.length)return
    const hull=steel(0x3c4755),metal=steel(0x788390),paint=steel(0xc43625),glass=steel(0x101f2a),grey=steel(0x222930)
    const box=(parent,mat,x,y,z,w,h,d)=>mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z)
    const cylinder=(g,mat,x,y,z,r,h)=>mesh(g,new T.CylinderGeometry(r,r,h,12),mat,x,y,z)
    function vessel(isSub){
        const g=new T.Group()
        if(isSub){
            mesh(g,new T.SphereGeometry(1,32,16).scale(7.1,7.7,62),grey,0,-2.3,0)
            mesh(g,new T.SphereGeometry(1,24,12).scale(2.7,6.4,9),hull,0,6.4,-11)
            box(g,grey,0,8,-11,5,7,13)
            box(g,metal,0,9,-11,16,.44,3)
            box(g,grey,0,1,47,23,.8,6)
            box(g,grey,0,3,48,1.12,12,6)
            for(const z of [-13,-9]){
                cylinder(g,metal,0,14,z,.23,8)
                cylinder(g,paint,0,18,z,.34,1.7)
            }
            for(let i=0;i<6;i++)box(g,metal,0,5.44-i*.083,i*4,3,.14,3)
        }else{
            // Broad waterline, tapered bow, angled deck, island and two radar masts.
            const shape=new T.Shape()
            for(const [i,[x,z]] of [[-24,125],[-27,36],[-34,-47],[-17,-122],[13,-122],[29,-57],[31,95],[22,125]].entries()){
                if(!i)shape.moveTo(x,z)
                else shape.lineTo(x,z)
            }
            shape.closePath()
            const top=new T.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false}).rotateX(-PI/2)
            mesh(g,top,hull,0,17,0)
            box(g,grey,0,4,3,36,21,201)
            box(g,metal,0,15,2,42,5.8,207)
            for(let k=0;k<8;k++)box(g,hull,0,7,-101-k*2.1,35-k*3.5,20,2.3)
            for(const s of [-1,1]){
                box(g,paint,10*s,19.1,0,.93,.18,229)
                for(let j=-9;j<=9;j++)box(g,metal,19*s,8.3,10*j,1,5,7)
                for(let j=0;j<7;j++)box(g,metal,s*(1.1+j*1.14),19.17,104,.7,.22,13)
            }
            for(let k=-9;k<=9;k++)box(g,metal,0,19.1,k*10,.57,.19,6)
            box(g,hull,19,27,12,12,18,55)
            box(g,paint,19,34,12,13,2.4,55.5)
            box(g,glass,19,38,7,15,4.4,49)
            box(g,metal,19,41,7,16,2,51)
            for(const z of [-6,18]){
                cylinder(g,grey,19,52,z,.61,22)
                box(g,metal,19,60,z,13,2.4,1.38).rotation.y=z*.12
                mesh(g,new T.SphereGeometry(3,14,8),metal,19,45,z)
            }
        }
        batch(g)
        if(!isSub){
            for(const part of bandit.children){
                if(!part.isMesh)continue
                const row=new T.InstancedMesh(part.geometry,part.material,7)
                for(let k=0;k<7;k++)row.setMatrixAt(k,new T.Matrix4().makeRotationY(.66).setPosition(-18,21,-60+k*21))
                row.name='Parked'
                g.add(row)
            }
            lamps(g,Array.from({length:43},(_,i)=>V(10*(i%2?1:-1),19.5,-110+i*5)),0xff5439,10)
        }
        const wake=fleetTypes[0].getObjectByName('Wake').clone()
        wake.scale.set(isSub?.67:2.5,isSub?.75:1.65,1)
        wake.position.z=isSub?104:227
        g.add(wake)
        g.traverse(m=>{if(m.isMesh&&m!==wake)m.layers.enable(1)})
        return g
    }
    for(const [type,x,z,h,delay] of [['carrier',610,950,PI,0],['sub',-1020,2960,2.98,12],['sub',1520,3770,-1.4,20]]){
        const obj=new T.Group(),model=vessel(type==='sub')
        model.position.y=-16
        obj.add(model)
        obj.position.set(x,16,z)
        obj.rotation.y=-h
        obj.visible=false
        scene.add(obj)
        const e={obj,type,ship:true,name:type==='sub'?'Submarine':'Carrier',home:obj.position.clone(),vel:V(),h,delay}
        navy.push(e)
        registerShip(model,e)
        resetWarship(e)
    }
    torpedoModel=new T.Group()
    mesh(torpedoModel,new T.CylinderGeometry(.64,.65,7,10),grey).rotation.x=PI/2
    const tip=glow(0xff6440,12)
    torpedoModel.add(tip)
}
function clearTorpedo(i){
    const {obj}=torpedoes[i]
    clearTrails(obj)
    obj.removeFromParent()
    torpedoes.splice(i,1)
}
function moveFleet(dt){
    const f=flight
    if(!f.armada||f.phase==='deck'||f.phase==='launch')return
    // The deck, hook, escort screen and approach cues all use the moving ship's frame.
    const travel=Math.min(baseZ-4060,(3.1+1.7*clamp((baseZ-4060)/950))*dt)
    fleet.position.z=baseZ-=travel
    wireZ=baseZ+90
    if(f.phase==='trapped')player.position.z-=travel
}
function navalAttack(dt){
    const f=flight,t=f.time-f.combatStart
    for(const e of navy){
        if(e.health<=0||!e.obj.visible)continue
        const p=e.obj.position,sub=e.type==='sub'
        const speed=(sub?3.45:4.3)*Math.exp(-t/184)*(1-e.flood)
        e.vel.copy(forward(e.h)).multiplyScalar(speed)
        p.addScaledVector(e.vel,dt)
        if(!sub){
            if(e.health<240)exhaustSmoke(e,p.clone().add(V(13,15,9)),14,true)
            continue
        }
        // A damaged pressure hull forces the boat to stay up.
        const was=e.dived
        const clock=(t+e.delay-12)%32
        const depth=e.breach||e.health<e.max*.7?0:clamp(Math.min((clock-18)/3,(31-clock)/3))*23
        p.y=16-depth-e.flood*3
        e.dived=depth>1
        e.surfaceIn=e.dived?Math.ceil(31-clock):0
        e.obj.getObjectByName('Wake').visible=!e.dived
        if(e.dived&&target===e&&!canTrack(e))chooseTarget()
        if(was&&!e.dived){splash(p,.74);announce('Submarine surfaced',1.4)}
        if((e.cooldown-=dt)<=0&&!e.dived&&!jammed(e)){
            e.cooldown=37
            const obj=torpedoModel.clone()
            scene.add(obj)
            obj.position.copy(p).setY(.72)
            torpedoes.push({obj})
            linePath(obj,V(0,0,2),42,2.7,.89)
            announce('Torpedo    /    Z orders cover',2.4)
            worldSound('rocket',p,.76,.62)
        }
    }
    for(let i=torpedoes.length-1;i>=0;i--){
        const torpedo=torpedoes[i].obj,p=torpedo.position
        const goal=V(0,.78,baseZ-75),dir=goal.clone().sub(p),d=dir.length()
        torpedo.lookAt(p.clone().sub(dir))
        p.addScaledVector(dir.normalize(),58*dt)
        if(d<820&&f.wingOrder===1){
            const guard=escorts[i%2].getWorldPosition(V()).add(V(0,12,0))
            beam(guard,p,0xffc670,1.35,.24)
            blast(p,'water')
            clearTorpedo(i)
            f.score+=110
            announce('Screen intercepted torpedo   +110')
        }else if(d<37){
            clearTorpedo(i)
            damageCarrier(10)
            if(mode!=='air')return
        }else if(Math.random()<9*dt)particle(p,V(0,1,0),1.22,3.6,0xdde9ed,true)
    }
}
function wingOrder(){
    flight.wingOrder=(flight.wingOrder+1)%orders.length
    announce('Vanguard    /    '+orders[flight.wingOrder],1.8)
    chime()
}
function wingAssignment(j,i,assigned){
    const p=j.position,cover=flight.wingOrder===1
    if(flight.wingOrder===2&&target&&!target.dived)return target
    let best=Infinity,pick=null
    for(const e of enemies){
        if(e.ship)continue
        const score=e.obj.position.distanceTo(cover?player.position:p)
        if(score>(cover?1700:3050))continue
        const cost=score+(e===assigned?1150:0)-(e.ace?230:0)
        if(cost<best){pick=e;best=cost}
    }
    return pick
}
function combatPlan(e,d,t,dt){
    // Pairs enter from opposite bearings. One commits while the other offsets, then they swap.
    const p=e.obj.position,even=e.slot%2===0,sign=even?1:-1
    const leader=(Math.floor(t/8)+Math.floor(e.slot/2))%2===Number(even)
    e.evadeIn-=dt
    e.dodge=Math.max(0,e.dodge-dt)
    if(t>2&&e.evadeIn<=0&&rockets.some(r=>r.victim===e&&r.obj.position.distanceToSquared(p)<760**2)){
        e.dodge=e.ace?1.65:1.04
        e.evadeIn=6
    }
    const engage=t>(flight.wave===1?6.5:2.4)
    const q=player.position.clone().addScaledVector(ahead,clamp(d/540,.25,1.85)*flight.speed)
    let altitude=player.position.y+Math.sin(t*.69+e.seed)*201
    let heading=e.h
    if(e.launching>0){
        e.launching-=dt
        e.tactic='Launch'
        return {heading:e.h,altitude:1170}
    }
    if(e.dodge>0){
        e.tactic='Break'
        heading=e.h+sign*1.48
        altitude=p.y+sign*405
    }else if(!flight.adventure&&deckDistance(p)>4400){
        e.tactic='Regroup'
        heading=Math.atan2(-p.x,p.z-baseZ)
    }else if(!engage&&d<1900){
        e.tactic='Screen'
        heading+=Math.sin(t*.69+e.seed)*.185
    }else if(d<370){
        e.tactic='Extend'
        heading+=sign*.25
        altitude+=220
    }else{
        e.tactic=leader?'Pursue':'Flank'
        if(!leader){
            q.addScaledVector(forward(flight.heading+PI/2),sign*clamp(.52*d,180,650))
            altitude+=sign*180
        }
        heading=Math.atan2(q.x-p.x,p.z-q.z)
    }
    return {heading,altitude}
}

// The pickup helicopter and its cable use the same world coordinates as the pilot.
const sar=new T.Group()
let rescueHeli,winch,landingRing,pilotBeacon
function initPickup(){
    rescueHeli=patrols[0].heli.clone()
    rescueHeli.name='Rescue One'
    const stripe=new T.MeshBasicMaterial({color:0xf35223})
    for(const sign of [-1,1]){
        mesh(rescueHeli,new T.BoxGeometry(.08,.32,1.13),stripe,sign*1.899,-.52,.11)
        mesh(rescueHeli,new T.BoxGeometry(.08,1.02,.32),stripe,sign*1.899,-.52,.11)
    }
    mesh(rescueHeli,new T.BoxGeometry(2.7,.15,.15),steel(0x422e20),2.1,1.5,0)
    sar.add(rescueHeli)
    winch=mesh(sar,new T.CylinderGeometry(.039,.039,1,8),steel(0xffab39))
    landingRing=mesh(sar,new T.RingGeometry(32,34,60),new T.MeshBasicMaterial({color:0x73fce5,transparent:true,opacity:.8,side:T.DoubleSide}))
    landingRing.rotation.x=-PI/2
    pilotBeacon=glow(0xff7613,14)
    sar.add(pilotBeacon)
    sar.visible=false
    scene.add(sar)
}
function resetPickup(){
    sar.visible=false
    if(rescue)rescue.visible=false
    flight.pickup=null
}
function beginPickup(){
    const f=flight,p=rescue.position
    f.ejected=true
    phase('rescue')
    radioStop()
    while(rockets.length)removeRocket(rockets.length-1)
    while(torpedoes.length)clearTorpedo(torpedoes.length-1)
    clearTrails()
    setTarget(null)
    f.boost=f.assist=f.guide=false
    const h=Math.max(0,p.y-terrain(p.x,p.z))
    const dir=forward(f.heading),right=forward(f.heading+PI*.5)
    const time=clamp(5+h*.021,6,18)
    const drop=p.clone().addScaledVector(dir,time*9+f.speed*.13).addScaledVector(right,time*4)
    drop.y=terrain(drop.x,drop.z)+2
    landingRing.position.copy(drop)
    sar.visible=landingRing.visible=rescueHeli.visible=true
    pilotBeacon.visible=winch.visible=false
    rescue.children[0].visible=true
    rescue.children[1].visible=true
    rescue.children[1].position.set(0,0,0)
    rescueHeli.position.copy(drop).addScaledVector(dir,160).addScaledVector(right,72).setY(p.y+86)
    f.pickup={dir,right,stage:'Descent',drop,age:0,timer:0,signalled:false,time,wind:weather.wind,hoist:0}
    $('ejectBtn').hidden=true
    sfx('flare',.86,.72)
}
function signalRescue(){
    const a=flight.pickup
    if(!a||a.signalled||a.stage==='Hoist')return
    a.signalled=pilotBeacon.visible=true
    sfx('flare',.91,.92)
    for(let i=0;i<6;i++)particle(rescue.position,V(i-3,26+i,2),2.3,6,0xff7716)
}
function rescueStep(dt){
    const f=flight,a=f.pickup,p=rescue.position,heli=rescueHeli.position
    a.age+=dt;a.timer+=dt
    const t=a.age
    rescueHeli.getObjectByName('Main rotor').rotation.y=t*33
    rescueHeli.getObjectByName('Tail rotor').rotation.x=t*68
    const chute=rescue.children[0],pilot=rescue.children[1]
    if(a.stage==='Descent'){
        const turn=stick.active?stick.x:Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))
        const forwardStick=stick.active?stick.y:Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))
        const opening=clamp((t-.32)*2.15,.001,1)
        chute.scale.setScalar(opening)
        rescue.rotation.z=smooth(rescue.rotation.z,-.25*turn+.061*Math.sin(t*3),4,dt)
        rescue.rotation.y=-f.heading-turn*.54
        p.addScaledVector(a.dir,dt*(f.speed*.47*Math.exp(-3.6*t)+(8+forwardStick*8)*opening))
        p.addScaledVector(a.right,dt*(turn*13+a.wind*3)*opening)
        const height=p.y-terrain(p.x,p.z)
        // Compress the high-altitude leg, then settle to a slow canopy descent near the ground.
        const descent=Math.max(6.5,(height-25)/Math.max(.8,a.time-t))
        p.y+=dt*(81*Math.exp(-3.9*t)-opening*descent)
        const ground=terrain(p.x,p.z)
        if(p.y<=ground+1.18){
            a.stage=ground>0?'Ground':'Water'
            a.timer=0
            a.accuracy=range(p,a.drop)
            a.wait=(a.accuracy<34?1:4.2)
            p.y=ground>0?ground+1.18:.72
            if(!ground)splash(p,.4)
            chute.visible=landingRing.visible=false
            rescue.rotation.z=0
        }
    }
    const falling=a.stage==='Descent'
    const wait=falling||a.timer<a.wait+(a.signalled?0:5)
    const anchor=p.clone().add(V(-3.26,17.5,0))
    const dest=wait&&a.stage!=='Hoist'?p.clone().addScaledVector(a.dir,a.signalled?32:82).addScaledVector(a.right,a.signalled?14:31).add(V(0,falling?17:24,0)):anchor
    const travel=dest.clone().sub(heli)
    if(a.stage!=='Hoist'||a.timer<3.74)heli.addScaledVector(travel,Math.min(1,dt*(a.stage==='Hoist'?4:1.52),dt*64/Math.max(.01,travel.length())))
    if(a.stage!=='Hoist'){
        heli.y=Math.max(heli.y,terrain(heli.x,heli.z)+12)
        rescueHeli.rotation.y=smooth(rescueHeli.rotation.y,wait?-.68:0,3.3,dt)
        if(!wait&&heli.distanceTo(anchor)<.6){
            a.stage='Hoist';a.timer=0
            sfx('latch',.6,.8)
        }
    }else{
        const length=18.45*(1-clamp((a.timer-1.1)/2.65))
        const cable=length*clamp(a.timer/1.12)
        winch.visible=cable>.06
        winch.scale.y=cable
        winch.position.copy(heli).add(V(3.26,1.5-cable*.5,0))
        pilot.position.set(heli.x+3.26-p.x,heli.y+1.5-length-.55-p.y,heli.z-p.z)
        if(a.timer>3.74){
            pilot.visible=false
            heli.addScaledVector(a.dir,dt*18)
            heli.y+=dt*8
        }
        if(a.timer>5.3){
            const bonus=(a.accuracy<34?350:0)+(a.signalled?150:0)
            f.score+=bonus
            finish(false,'Extracted   /   '+Math.round(a.accuracy)+' m from marker   /   +'+bonus+' points')
        }
    }
    if(a.signalled){
        pilotBeacon.position.copy(p).addScaledVector(a.dir,a.stage==='Descent'?0:6).y+=1.5
        pilotBeacon.material.opacity=.51+.4*Math.sin(t*8)
        if(a.stage!=='Hoist'&&Math.random()<dt*6)particle(pilotBeacon.position,V(1.2,6,1),2.13,2.6,0xee5328,true)
    }
}
function pickupCamera(){
    const a=flight.pickup,p=rescue.position
    player.visible=false
    const landing=clamp((93-(p.y-terrain(p.x,p.z)))/76),hoist=a.stage==='Hoist'
    const aim=p.clone().add(V(0,hoist?9:4,0))
    const offset=a.stage==='Descent'?landing:1
    camera.position.copy(p).addScaledVector(a.dir,-24+offset*11).addScaledVector(a.right,9+offset*23)
    camera.position.y+=a.stage==='Descent'?17+7*(1-landing):9
    camera.position.y=Math.max(camera.position.y,terrain(camera.position.x,camera.position.z)+5)
    camera.fov=A<1?72:53
    camera.updateProjectionMatrix()
    camera.lookAt(aim)
    camera.updateMatrixWorld()
}
function rescueHUD(){
    const a=flight.pickup,p=rescue.position
    const down=a.stage==='Descent',hoist=a.stage==='Hoist'
    const x=W*.5,y=H*.13,w=Math.min(W-38,420)
    ctx.clearRect(0,0,W,H)
    ctx.save()
    ctx.textBaseline='middle'
    plate(x-w/2,y-25,w,62,'#061729df')
    plate(x-w/2,y-25,3,62,hot)
    text('RESCUE ONE    /    '+a.stage.toUpperCase(),x,y-5,16,snow)
    const prompt=a.signalled?'SIGNAL RECEIVED':touchScreen?'TAP SIGNAL':'SPACE   FLARE'
    const guidance=touchScreen?'STEER':'WASD   STEER'
    text(hoist?'WINCH ATTACHED':down?guidance+'    /    '+prompt:'HELICOPTER INBOUND    /    '+prompt,x,y+18,13,green)
    if(down){
        const delta=a.drop.clone().sub(p),u=delta.dot(a.right),v=delta.dot(a.dir)
        const cy=H*.79
        plate(x-76,cy-17,152,54,'#041627c7')
        text(Math.round(p.y-terrain(p.x,p.z))+' M ALT',x,cy,13,snow)
        const dist=Math.hypot(u,v)
        text(dist<34?'ON TARGET':Math.round(dist)+' M    '+(Math.abs(u)>Math.abs(v)?u>0?'RIGHT':'LEFT':v>0?'AHEAD':'BACK'),x,cy+21,13,dist<34?green:hot)
        const q=project(a.drop)
        if(!q.behind&&q.y>y+50&&q.y<H-30)circle(q.x,q.y,17,green,2)
    }
    ctx.restore()
}

// A bank of bounded volumes supplements the far clouds. Sample the packed 3D noise
// already used by the blast shader, integrating only the portion crossed by each ray.
const vaporBanks=new T.Group(),glassScene=new T.Scene()
const glassCamera=new T.OrthographicCamera(-1,1,1,-1,0,2)
const copyOrigin=new T.Vector2(),drawSize=new T.Vector2()
let vaporMaterial,glassPass
function initAtmosphere(){
    vaporMaterial=new T.ShaderMaterial({
        uniforms:{...skyUniforms,field:{value:noiseField},sun:{value:sunDir},steps:{value:12}},
        side:T.BackSide,transparent:true,depthWrite:false,
        vertexShader:`
            varying vec3 edge,origin,seed;
            void main(){
                vec3 scale=vec3(modelMatrix[0].x,modelMatrix[1].y,modelMatrix[2].z);
                edge=position;
                origin=(cameraPosition-modelMatrix[3].xyz)/scale;
                seed=modelMatrix[3].xyz*.00032;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec3 edge,origin,seed;
            uniform float steps,drift,storm,night,dusk,flash;
            uniform vec3 sun;
            uniform sampler2D field;
            `+noiseVolumeGL+`
            float density(vec3 p){
                vec3 q=p*vec3(3.3,1.68,2.1)+seed*23.-vec3(drift*.0012,0.,0.);
                float n=noise3(q)*.34+noise3(q.yzx*2.22)*.165+noise3(q*5.63)*.072;
                float body=.63-dot(p,p)+n;
                return smoothstep(-.07,.28,body)*smoothstep(-.78,-.31,p.y);
            }
            void main(){
                vec3 dir=normalize(edge-origin);
                vec3 plane=(-sign(dir)-origin)/(dir+vec3(.00001));
                float entry=max(0.,max(plane.x,max(plane.y,plane.z)));
                float dist=length(edge-origin);
                float stride=max(.0,dist-entry)/steps;
                float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
                vec3 pos=origin+dir*(entry+jitter*stride);
                vec3 col=vec3(0.);
                float a=0.;
                for(int i=0;i<20;i++){
                    if(float(i)>=steps||a>.975)break;
                    float amount=density(pos);
                    if(amount>.008){
                        float lit=clamp(.47+.49*pos.y+.43*(amount-density(pos+.23*sun)),0.,1.);
                        vec3 c=mix(vec3(.34,.426,.547),vec3(1.18,1.15,1.105),lit);
                        c*=mix(vec3(1.),vec3(1.04,.72,.6),dusk);
                        c*=mix(vec3(1.),vec3(.49,.58,.69),storm);
                        c*=mix(vec3(1.),vec3(.13,.217,.33),night);
                        float alpha=(1.-a)*(1.-exp(-amount*stride*3.2));
                        col+=(c+flash*.38)*alpha;
                        a+=alpha;
                    }
                    pos+=dir*stride;
                }
                if(a<.005)discard;
                gl_FragColor=vec4(col/a,.83*a);
            }`
    })
    for(const [x,y,z,w,h,d] of [[-1540,1000,1840,1450,425,750],[2360,1420,-780,2350,632,1320],
        [-5140,1430,-5400,2670,654,1370],[-7920,1220,-10750,2460,660,1870],[13130,1250,4580,2350,650,1410],
        [18500,1140,-8600,2250,575,1540],[-17100,1070,-8200,2040,428,1150],[235,970,9600,2180,477,1410],
        [-2320,1280,17850,2960,592,1820],[7190,1580,-16150,3030,701,1710]]){
        const bank=mesh(vaporBanks,volumeBox,vaporMaterial,x,y,z)
        bank.scale.set(w,h,d)
        bank.renderOrder=1
    }
    scene.add(vaporBanks)
    glassPass=new T.ShaderMaterial({
        depthTest:false,depthWrite:false,toneMapped:false,
        uniforms:{picture:{value:null},instrument:{value:flightDisplays[1]},noiseMap:{value:assets.swell},
            time:gameTime,inside:{value:false},wet:{value:0},heat:{value:0},aspect:{value:1},
            nozzle:{value:new T.Vector4()},tilt:{value:0},night:skyUniforms.night},
        vertexShader:`varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader:`
            varying vec2 st;
            uniform sampler2D picture,instrument,noiseMap;
            uniform vec4 nozzle;
            uniform bool inside;
            uniform float time,wet,heat,aspect,tilt,night;
            float jet(vec2 p){
                p.x*=aspect;
                float t=-p.y;
                return smoothstep(-.012,.025,t)*(1.-smoothstep(.08,.38,t))*(1.-smoothstep(.0,.033+.26*max(0.,t),abs(p.x)));
            }
            vec3 drops(vec2 p,float seed){
                vec2 id=floor(p);
                float n=fract(sin(dot(id,vec2(31.14,19.7))+seed)*4515.);
                vec2 q=fract(p)-.5+vec2(n-.5,fract(71.*n)-.5)*.44;
                float r=length(q*vec2(1.18,.8));
                float bead=(1.-smoothstep(.045,.16,r))*step(.57,n);
                return vec3(q*bead,bead*max(0.,.29-q.y*3.));
            }
            void main(){
                vec2 uv=st;
                vec3 glints=vec3(0.);
                if(inside){
                    if(wet>.001){
                        vec2 p=vec2((st.x-.5)*aspect,st.y);
                        p.x-=p.y*(p.x*.38+tilt*.3);
                        vec3 water=drops(p*vec2(48.,32.)-vec2(0.,time*4.9),2.3);
                        water+=drops(p*vec2(26.,14.)-vec2(.0,time*10.5),9.7);
                        uv+=water.xy*.108*wet;
                        glints+=water.z*wet*.33;
                    }
                    // A mirrored, curved image of the live centre display reflected off the glass.
                    vec2 q=vec2(.5-st.x,st.y-.75);
                    q.y+=.48*q.x*q.x+.022*tilt;
                    vec2 panel=vec2(q.x*3.5,-q.y*5.2)+.5;
                    if(min(panel.x,panel.y)>.0&&max(panel.x,panel.y)<1.){
                        float rim=smoothstep(.0,.15,min(.5-abs(panel.x-.5),.5-abs(panel.y-.5)));
                        glints+=texture2D(instrument,panel).rgb*rim*vec3(.128,.217,.197)*(.66+night*.46);
                    }
                    glints+=vec3(.012,.024,.028)*smoothstep(.14,.57,length(q));
                }else{
                    float plume=max(jet(st-nozzle.xy),jet(st-nozzle.zw));
                    if(plume>.001){
                        vec2 distortion=texture2D(noiseMap,st*vec2(.41,.21)+vec2(.0,time*.38),1.2).xy-.5;
                        uv+=plume*heat*distortion*.023;
                    }
                }
                gl_FragColor=vec4(texture2D(picture,clamp(uv,.001,.999)).rgb+glints,1.);
            }`
    })
    mesh(glassScene,new T.PlaneGeometry(2,2),glassPass).frustumCulled=false
}
function updateVolumes(){
    vaporBanks.visible=quality>=.69&&mode==='air'
    if(!vaporBanks.visible)return
    vaporBanks.position.x=Math.sin(skyUniforms.drift.value*.0007)*580
    vaporMaterial.uniforms.steps.value=quality>.9?18:10
    for(const bank of vaporBanks.children)bank.visible=bank.position.distanceToSquared(camera.position)<(quality>.9?9200:5600)**2
}
function renderGlass(){
    const f=flight
    if(quality<.69||!f.hp||!view&&(!f.boost||reduced))return
    const u=glassPass.uniforms
    renderer.getDrawingBufferSize(drawSize)
    const prev=u.picture.value
    if(!prev||prev.image.width!==drawSize.x||prev.image.height!==drawSize.y){
        prev?.dispose()
        const tex=u.picture.value=new T.FramebufferTexture(drawSize.x,drawSize.y)
        tex.magFilter=tex.minFilter=T.LinearFilter
    }
    renderer.copyFramebufferToTexture(copyOrigin,u.picture.value)
    u.inside.value=!!view
    u.wet.value=reduced?0:weather.rain
    u.aspect.value=A
    u.tilt.value=f.bank
    u.heat.value=f.boost?1:0
    if(!view){
        const [p,q]=exhausts.map(e=>e.burner.getWorldPosition(V()).project(camera))
        u.nozzle.value.set(.5+.5*p.x,.5+.5*p.y,.5+.5*q.x,.5+.5*q.y)
    }
    const prevClear=renderer.autoClear
    renderer.autoClear=false
    renderer.render(glassScene,glassCamera)
    renderer.autoClear=prevClear
}

let touchScreen=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<1100
window.addEventListener('pointerdown',e=>{
    touchScreen=e.pointerType==='touch'
    if(mode==='air')$('touch').hidden=!touchScreen
},true)
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const header=document.querySelector('header'),footer=document.querySelector('footer')
let W,H,A,last=0,helpFrom='home',heading=2.3,tilt=.36,zoom=1,orbitTime=0,quality=1,frames=0,stamp=0
function resize(){
    W=innerWidth;H=innerHeight;A=W/H
    camera.aspect=A
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.5,devicePixelRatio,(quality<.65?1600:2000)/W)*quality)
    const shadowSize=quality<.65?512:quality<1?1024:1536
    if(sun.shadow.mapSize.x!==shadowSize){
        sun.shadow.map?.dispose()
        sun.shadow.map=null
        sun.shadow.mapSize.setScalar(shadowSize)
    }
    renderer.setSize(W,H,false)
    const pixel=Math.min(2,devicePixelRatio)
    hud.width=W*pixel;hud.height=H*pixel
    ctx.setTransform(pixel,0,0,pixel,0,0)
    if(mode==='chart')refreshChart()
}
window.addEventListener('resize',resize)
function menu(t,dt=0) {
    const hangar=mode==='hangar',narrow=A<=1.1
    const width=clamp(A/1.778,.49,1.18)
    const size=Math.max(activeJet.span*.98,activeJet.length*.96)/18
    const wideWing=activeJet.span>18
    const compact=!narrow&&W<960
    const z=hangar?(narrow?Math.max(34/A,48):(compact?30.4:26.9)/Math.min(width,1))*zoom*size:
        (narrow?Math.max(25.5/A,36):23.2/width)*Math.max(1,size*(wideWing?1.04:.96))
    fleet.rotation.y=1.12
    fleet.visible=!hangar
    for(const ship of escorts)ship.visible=false
    camera.position.set(narrow?0:-19,narrow?148:131,baseZ+(narrow?805:548))
    camera.rotation.set(hangar?0:-.032,0,0,'YXZ')
    camera.fov=40
    camera.updateProjectionMatrix()
    const drift=reduced?0:Math.sin(t*.42)
    if(hangar&&!dragging&&!reduced&&elapsed>orbitTime)heading+=dt*.133
    // Leave room for the long nose as it swings toward the near edge of the screen.
    const center=(wideWing?.092:.12+.066*Math.min(0,Math.sin(heading)))+(compact?.018:0)
    const x=narrow?(hangar?0:wideWing?-1.75:.78):hangar?z*center*A:(wideWing?3.42:4.98)*size
    player.position.copy(camera.position).add(V(x,z*(hangar?(narrow?.103:.052):(narrow?.016:-.032))+drift*.132,-z))
    if(hangar){
        player.rotation.set(0,heading,0,'YXZ')
        player.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),tilt))
    }else{
        const bank=wideWing?.24:activeJet.name==='Shrike'?.288:.364
        player.rotation.set(-.113+drift*.017,2.315+.025*Math.sin(t*.248),bank+.037*drift,'YXZ')
    }
    formation.visible=!hangar&&!narrow
    for(let i=0;i<formation.children.length;i++){
        const jet=formation.children[i]
        const d=i?317:229
        const wobble=Math.sin(t*.198+i)
        jet.position.copy(camera.position).add(V(d*((i?.138:.037)+wobble*.023)*width,d*((i?.221:.192)+wobble*.021),-d))
        jet.rotation.set(-.103,2.025,.425+wobble*.12,'YXZ')
    }
}
function changeMode(next){
    $('fieldLaunch').hidden=true
    document.body.removeAttribute('data-film')
    $('filmBtn').hidden=true
    $('ejectBtn').hidden=true
    if(mode==='air'&&next!=='air')stopEffects()
    if(mode==='hangar'&&next!=='hangar')stopAudition()
    mode=next
    $('campaignPanel').hidden=mode!=='campaign'
    $('transmission').hidden=true
    $('chart').hidden=mode!=='chart'
    document.body.toggleAttribute('data-adventure',!!flight.adventure)
    if(!flight.adventure){
        const gun=document.querySelector('#touch [data-key="Space"]')
        gun.textContent='Gun'
        gun.hidden=false
        gun.classList.remove('active')
    }
    if(mode==='pause')checkpoint()
    $('launchPanel').hidden=mode!=='air'||flight.phase!=='deck'
    if(mode==='air')fleet.visible=true
    document.body.dataset.phase=mode==='air'?flight.phase:''
    if(mode==='pause'||mode==='home')radioStop()
    keys.clear()
    stick.active=false
    dragging=null
    $('stick').firstElementChild.style.transform=''
    document.body.className=mode
    const home=mode==='home',hangar=mode==='hangar',pause=mode==='pause',end=mode==='lost'||mode==='won'
    $('home').hidden=!home
    $('viewer').hidden=!hangar
    $('help').hidden=mode!=='help'
    $('result').hidden=!(pause||end)
    $('panel').hidden=!pause&&!end&&mode!=='help'
    $('touch').hidden=!touchScreen||mode!=='air'
    header.hidden=!(home||hangar)
    footer.hidden=!home
    $('shade').hidden=header.hidden
    formation.visible=home
    if(mode!=='air')ctx.clearRect(0,0,W,H)
    if(hangar){
        heading=2.33;tilt=.403;zoom=1;orbitTime=elapsed+4
    }
    if(pause||end){
        const f=flight
        $('sortieTitle').textContent=f.practice?'Landing practice':f.armada?'Fleet battle   /   Iron Tide':'Operation Breakwater'
        $('status').textContent=pause?'Paused':mode==='won'?(f.practice?'On deck':'Mission complete'):f.fleetHP?'Aircraft lost':'Fleet lost'
        const recap=f.practice?(f.assist?'Assisted':'Manual')+'   /   '+f.goArounds+' go-arounds':f.kills+' aircraft   /   '+f.sunk+' ships   /   '+f.score+' points'
        $('report').textContent=(pause?(f.phase==='combat'?'Wave '+f.wave+' of 3':f.phase.toUpperCase()):f.outcome)+'   /   '+recap
        $('go').querySelector('span').textContent=pause?'Resume':'Fly again'
        $('retry').hidden=end
        $('manual').hidden=end
        $('pauseSettings').hidden=end
        $('logbook').hidden=!(f.adventure&&pause&&f.phase==='combat')
        $('retry').textContent=f.adventure?'Restart at checkpoint':'Restart mission'
        if(f.adventure){
            const finale=finished(0)
            $('sortieTitle').textContent=mode==='won'?(finale?'Act II   /   False dawn':'Act I   /   The lost wing'):quest()?(voyage.track?'Side quest':'Story mode   /   '+actName(voyage.chapter)):'Free flight'
            $('status').textContent=pause?'Paused':mode==='won'?(finale?'All home':'Wing recovered'):'Aircraft lost'
            $('report').textContent=pause?(quest()?.name||'Free flight')+'   /   '+(f.phase==='combat'?adventureTask():'Carrier recovery'):
                mode==='won'?(finale?'Lark lands safely. At the pier, Inez hands Vale two coffees. All ten missions complete. The Ember finish is yours.':'Echo is back aboard. Inez is safe, but her distress call is still broadcasting. Aurora finish unlocked.'):f.outcome+'   /   '+(quest()?.name||'Free flight')
            $('go').firstChild.textContent=pause?'Resume':mode==='won'?(finale?'Explore islands':'Continue to Act II'):'Retry checkpoint'
        }
        if(f.ejected&&mode==='lost')$('status').textContent='Pilot rescued'
        if(pause&&f.field)$('report').textContent=f.field.base.name+' air base   /   '+f.phase
        if(pause&&f.ejected)$('report').textContent='Pilot recovery   /   '+f.pickup.stage
        $('go').focus({preventScroll:true})
    }
    if(mode==='help'){
        $('panel').scrollTop=0
        $('close').focus({preventScroll:true})
    }
    if(mode==='air'){document.activeElement.blur();formation.visible=false}
    if(graphics==='auto'&&quality<1&&(hangar||home)){quality=1;resize()}
    frames=0
    last=performance.now()
    mixEngine()
}
function finish(won,msg){
    flight.outcome=msg
    if(won){
        if(flight.adventure){
            voyage.chapter++
            Object.assign(voyage,{aurora:true,ember:voyage.ember||finished(0),track:freeFlight,location:[0,820,baseZ]})
            waypoint=null
            $('aurora').hidden=false
            $('ember').hidden=!voyage.ember
            saveAdventure()
        }
        flight.score+=Math.ceil(flight.hp+flight.fleetHP)*5+(flight.assist?0:500)
        for(const [i,n] of [392,494,587,784].entries())tone(n,n,.69,.19,false,i*.13)
    }
    changeMode(won?'won':'lost')
}
function mainMenu(){
    resetBattle()
    changeMode('home')
    menu(elapsed)
}
function manual(){
    helpFrom=mode
    changeMode('help')
}
function closeManual(){
    changeMode(helpFrom)
    if(mode==='home')$('controls').focus({preventScroll:true})
}
function toggleAudio(){
    audioOn=!audioOn
    if(!audioOn){radioStop();stopEffects()}
    soundInit()
    refreshAudio()
    savePrefs()
    if(audioOn)chime()
}
async function toggleScreen(){
    try{
        if(document.fullscreenElement)await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
    }catch{
        $('screen').title='Use F11 for full screen'
    }
}
document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement
    $('screen').querySelector('use').setAttribute('href',full?'#shrink':'#expand')
    $('screen').title=full?'Exit full screen':'Full screen'
    $('screen').setAttribute('aria-label',$('screen').title)
})
const buttons={
    campaign:openStory,leaveStory:mainMenu,launchStory,storyMap:openChart,
    adventure:openChart,closeChart,depart,logbook:openChart,mapBtn:openChart,
    start:()=>launchMission(),practice:()=>launchMission(true),launchBtn:launchFromDeck,inspect:()=>changeMode('hangar'),controls:manual,back:mainMenu,close:closeManual,
    armada:()=>launchMission(false,false,true),fieldLaunch:departRunway,landHere:landFromMap,
    go:()=>mode==='pause'?changeMode('air'):mode==='won'&&flight.adventure&&!finished(0)?openStory():launchMission(flight.practice,flight.adventure,flight.armada),retry:()=>launchMission(flight.practice,flight.adventure,flight.armada),quit:mainMenu,
    manual,sound:toggleAudio,screen:toggleScreen,pauseButton:()=>changeMode('pause')
}
for(const [id,action] of Object.entries(buttons)){
    $(id).onclick=()=>{
        if(!player)return
        if(id!=='sound')chime()
        action()
    }
}
const paints=[0xffffff,0x6e819e,0xffc78a,0x52c3ca,0xff6552]
const swatches=Array.from(document.querySelectorAll('.swatch'))
swatches.forEach((control,i)=>{
    control.onclick=()=>{
        chime()
        player.children[0].material.color.setHex(paints[i])
        $('finish').textContent=control.title
        swatches.forEach((btn,j)=>{
            btn.classList.toggle('active',i===j)
            btn.setAttribute('aria-pressed',String(i===j))
        })
    }
})
function press(code){
    if(code==='KeyV'){toggleFilm();return}
    if(film.full)film.full=false
    keys.add(code)
    if(flight.phase==='rescue'){if(code==='Space')signalRescue();return}
    if(code==='KeyC'&&flight.phase!=='crash')view=1-view
    if(flight.field&&flight.phase!=='crash'){fieldControls(code);return}
    if(flight.phase==='combat'&&code==='KeyB'&&flight.adventure){requestRunway();return}
    if(flight.phase==='combat'&&code==='KeyZ'&&!flight.adventure){wingOrder();return}
    if(flight.phase==='deck'&&['Space','ShiftLeft','ShiftRight','Enter'].includes(code))launchFromDeck()
    if(flight.phase!=='combat'){recoveryControl(code);return}
    if(flight.adventure){
        if(code==='KeyG'&&!flight.encounter){
            const b=bases.find(b=>range(b)<3000)
            if(b)requestRunway(b,true)
            else announce('Move within 3 km of a runway')
            return
        }
        if(code==='KeyH'){
            flight.guide=!flight.guide&&!!destination()
            if(destination())voyage.guided=flight.guide
            stick.active=false
            announce(flight.guide?'Guide on':destination()?'Manual flight':'Set a waypoint on the map',1.8)
        }
        if(code==='Space')adventureAction()
        if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyQ','KeyE'].includes(code))flight.guide=false
    }
    if(code==='KeyF')fireMissile()
    if(code==='KeyX')dropFlares()
    if(code==='Tab'&&enemies.length){
        const available=enemies.filter(canTrack)
        if(available.length)setTarget(available[(available.indexOf(target)+1)%available.length],true)
    }
}
window.addEventListener('keydown',e=>{
    const code=e.code
    if($('settings').open)return
    if(!player||e.altKey||e.metaKey)return
    if(mode==='air'||code==='Escape')e.preventDefault()
    if(e.repeat)return
    if(mode==='air'&&film.full&&code==='Escape'){toggleFilm();return}
    if(mode==='chart'){
        if(code==='Escape'||code==='KeyM')closeChart()
        else if(code==='Enter'&&document.activeElement===document.body)$('depart').click()
        return
    }
    if(code==='KeyM'){
        if(mode==='campaign'||flight.adventure&&flight.phase==='combat'&&(mode==='air'||mode==='pause'))openChart()
        else toggleAudio()
        return
    }
    if(code==='Escape'||code==='KeyP'&&['pause','air'].includes(mode)){
        if(mode==='air')changeMode('pause')
        else if(mode==='pause')changeMode('air')
        else if(mode==='help')closeManual()
        else if(mode!=='home')mainMenu()
        return
    }
    if(mode==='home'&&code==='Enter'&&document.activeElement===document.body){$('campaign').click();return}
    if(mode==='hangar'&&code.startsWith('Arrow')){
        e.preventDefault()
        if(code==='ArrowLeft')heading-=.192
        if(code==='ArrowRight')heading+=.192
        if(code==='ArrowUp')tilt+=.105
        if(code==='ArrowDown')tilt-=.105
        orbitTime=elapsed+6
    }
    if(mode!=='air')return
    if(['KeyW','KeyS','KeyA','KeyD'].includes(code)||code.startsWith('Arrow'))stick.active=false
    press(code)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',()=>{
    if(mode==='air')changeMode('pause')
    keys.clear()
    dragging=null
})
document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
        if(mode==='air')changeMode('pause')
        if(ac)ac.suspend()
    }else if(ac&&audioOn)ac.resume()
})
const canvas=$('flight')
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
    if(mode==='hangar'){
        dragging={x:e.clientX,y:e.clientY}
        canvas.setPointerCapture(e.pointerId)
    }else if(mode==='air'&&e.pointerType==='mouse'){
        if(e.button===0)press('Space')
        if(e.button===2)press('KeyF')
    }
}
function axis(n){
    return Math.sign(n)*Math.pow(clamp((Math.abs(n)-.078)/.922),1.28)
}
canvas.onpointermove=e=>{
    if(mode==='hangar'&&dragging){
        heading+=(e.clientX-dragging.x)*.009
        tilt=clamp(tilt+(e.clientY-dragging.y)*.009,-1.43,1.43)
        dragging.x=e.clientX;dragging.y=e.clientY
    }
    if(mode!=='air'||film.full||e.pointerType!=='mouse'||!(e.movementX||e.movementY)||flight.assist||flight.adventure&&flight.guide&&flight.phase==='combat')return
    if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].some(k=>keys.has(k)))return
    Object.assign(stick,{active:true,px:e.clientX,py:e.clientY,x:axis((e.clientX-W/2)/(W*.31)),y:axis((H/2-e.clientY)/(H*.35))})
}
canvas.onwheel=e=>{
    if(mode==='hangar')zoom=clamp(zoom+e.deltaY*.001,.72,1.65)
}
window.addEventListener('pointerup',e=>{
    if(mode==='hangar'){dragging=null;orbitTime=elapsed+5}
    if(e.pointerType==='mouse'&&e.button===0)keys.delete('Space')
})
for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{
        b.setPointerCapture(e.pointerId)
        if(mode==='air')press(b.dataset.key)
    }
    b.onlostpointercapture=()=>keys.delete(b.dataset.key)
}
const pad=$('stick')
pad.onpointerdown=e=>{
    film.full=false
    if(flight.adventure)flight.guide=false
    pad.setPointerCapture(e.pointerId)
    pad.onpointermove(e)
}
pad.onpointermove=e=>{
    if(!pad.hasPointerCapture(e.pointerId))return
    const r=pad.getBoundingClientRect()
    const x=clamp((e.clientX-r.left-r.width/2)/48,-1,1)
    const y=clamp((e.clientY-r.top-r.height/2)/48,-1,1)
    Object.assign(stick,{x:axis(x),y:-axis(y),active:true})
    pad.firstElementChild.style.transform='translate('+x*42+'px,'+y*42+'px)'
}
pad.onlostpointercapture=()=>{
    pad.firstElementChild.style.transform=''
    stick.active=false
}
function frame(now){
    let dt=clamp((now-last)*.001,0,.16)
    last=now
    if(mode==='air'&&film.full)dt*=.35
    if(mode==='air'||mode==='hangar'||mode==='home'||mode==='campaign'){
        elapsed+=dt
        gameTime.value=elapsed
        if(mode==='air'){
            const n=Math.max(1,Math.ceil(dt*65))
            for(let i=0;i<n&&mode==='air';i++)simulate(dt/n)
            if(mode==='air'){
                chaseCamera(dt)
                if(flight.adventure)animateLandmarks(dt)
                updateWeather(dt)
                if(flight.phase==='crash')ctx.clearRect(0,0,W,H)
                else if(flight.phase==='rescue')rescueHUD()
                else if(flight.field)runwayHUD()
                else paintHUD()
                flightButtons()
                if(!frames)stamp=now
                if(++frames>=9){
                    if(graphics==='auto'&&now-stamp>335&&quality>.58){quality=now-stamp>768?.54:Math.max(.56,quality-.16);resize()}
                    frames=0
                }
            }
        }else if(mode==='campaign')storyScene(reduced?0:elapsed)
        else menu(reduced?0:elapsed,dt)
        engines(mode==='air'&&flight.boost)
        if(mode!=='air')updateWeather(dt)
        updateCockpit(dt)
        mixEngine()
        lightJet()
        updateVolumes()
        if(mode!=='air'||!film.full){
            renderer.render(scene,camera)
            if(mode==='air')renderGlass()
            renderCockpit()
            if(mode==='air'&&flight.adventure&&!film.life)renderSensor()
        }
        if(mode==='air')renderFilm()
    }
    requestAnimationFrame(frame)
}
async function boot(){
    initSettings()
    resize()
    await prepare()
    initEffects()
    initCockpit()
    createTaskForce()
    initOperations()
    initAtmosphere()
    initPickup()
    loadAdventure()
    initHangar()
    changeMode('home')
    menu(0)
    updateCockpit(0)
    updateWeather(0)
    lightJet()
    renderer.render(scene,camera)
    $('loading').hidden=true
    window.ready=true
    requestAnimationFrame(frame)
}
boot().catch(error=>{
    console.error(error)
    $('loading').textContent='Unable to initialize the 3D scene. Enable graphics acceleration in Chrome or Edge and reload.'
})


