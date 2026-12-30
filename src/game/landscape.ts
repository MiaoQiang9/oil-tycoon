import type Phaser from 'phaser'

export const SURFACE = 240

// Paint the static geology once. Only the cached texture is drawn on subsequent frames.
export function drawLandscape(scene: Phaser.Scene) {
  const g = scene.add.graphics()
  let seed = 137
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function rect(c: number, x: number, y: number, w: number, h: number) {
    g.fillStyle(c).fillRect(x, y, w, h)
  }
  function poly(c: number, ...coords: number[]) {
    const points = []
    for (let i = 0; i < coords.length; i += 2) points.push({ x: coords[i], y: coords[i+1] })
    g.fillStyle(c).fillPoints(points, true)
  }
  function line(c: number, w: number, x: number, y: number, u: number, v: number) {
    g.lineStyle(w, c).lineBetween(x, y, u, v)
  }
  function disk(c: number, x: number, y: number, r: number) {
    g.fillStyle(c).fillCircle(x,y,r)
  }

  for (let y = 0; y < 220; y++) {
    const k = y / 220
    const color = (Math.floor(78 + 178*k) << 16) + (Math.floor(167 + 58*k) << 8) + Math.floor(200 - 51*k)
    rect(color, 0, y, 1280, 1)
  }
  disk(0xffefb6, 828, 126, 44)
  disk(0xfff9d9, 828, 126, 38)
  for (const [x,y,s] of [[-15,112,1],[321,95,.8],[550,141,.6],[950,98,.65],[1150,121,1]]) {
    for (const [dx,r] of [[22,14],[48,26],[78,18],[100,10]]) disk(0xfff4d7,x+dx*s,y,r*s)
    g.fillStyle(0xfff4d7).fillEllipse(x+58*s,y+5*s,151*s,15*s)
  }
  for (const [x,y] of [[655,97],[683,110],[702,89],[644,116]]) {
    poly(0x553d33,x-9,y-3,x-3,y-3,x,y,x+4,y-4,x+10,y-5,x+4,y-2,x,y+3)
  }
  // Distant ridges and sunlit sandstone buttes.
  for (let x = -90; x < 1350; x += 72) {
    const y = 150 + rand()*35
    poly(0xe8b384,x-90,206,x,y,x+23,y-4,x+115,206)
  }
  function mesa(x: number, y: number, w: number, lit: number, shade: number) {
    const h = (211-y)*.68
    poly(lit,x-w*.65,211,x,y+h,x+w*.09,y+6,x+w*.18,y,x+w*.91,y,x+w,y+h,x+w*1.52,211)
    poly(shade,x-w*.65,211,x,y+h,x+w*.09,y+6,x+w*.18,y,x+w*.33,y,x+w*.24,y+h,x+w*.47,y+h+7,x+w*.57,211)
    for (let i=0;i<4;i++) {
      const u = x+w*(.39+i*.14)
      poly(shade,u,y+5,u+w*.05,y+7,u+w*.04,y+h*rand()+8)
    }
    rect(0xffce8b,x+w*.14,y,w*.79,3)
  }
  mesa(455,135,74,0xe99964,0xc97954)
  mesa(534,153,28,0xe99964,0xc97954)
  mesa(895,146,107,0xe99964,0xc97954)
  mesa(62,103,142,0xcb6943,0x964335)
  mesa(218,137,42,0xd77747,0xab5037)
  mesa(1187,112,107,0xc96840,0x984338)
  rect(0xe09a54,0,198,1280,42)
  for (let x=0;x<1280;x+=54) {
    g.fillStyle(0xc67541).fillEllipse(x,206,140,rand()*24)
  }
  rect(0xf3bd67,0,211,1280,29)
  for(let i=0;i<170;i++) rect(i%2?0xffdc8a:0xda9350,rand()*1280,212+rand()*27,3+rand()*32,1+rand()*2)

  // Timber trestle and wind pump at the western boundary.
  const dark = 0x502f27
  for (let i=0;i<7;i++) {
    const x=84+i*34
    line(dark,4,x,205,x+34,207)
    line(dark,3,x,214,x+34,216)
    rect(dark,x,198,6,26)
    rect(0xaf6737,x,198,2,26)
  }
  const center = 312
  for (const side of [-1,1]) {
    line(dark,5,center,133,center+side*18,226)
    line(dark,3,center-12*side,192,center+16*side,220)
    line(dark,3,center-6*side,164,center+12*side,192)
  }
  rect(dark,294,187,36,5)
  rect(dark,311,128,57,4)
  poly(0xa23f25,349,126,371,116,371,143,349,134)
  g.lineStyle(2,dark).strokeCircle(center,130,29)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    const at=(r:number,b:number)=>[center+r*Math.cos(b),130+r*Math.sin(b)]
    line(dark,2,center,130,at(37,a)[0],at(37,a)[1])
    poly(i%3?0xffebbd:0xbe452c,...at(12,a),...at(37,a),...at(36,a+.32),...at(12,a+.2))
  }
  disk(dark,center,130,6)
  disk(0xeab457,center,130,3)
  function cactus(x:number,y:number,s:number) {
    for (const [dx,top,base] of [[0,76,0],[-17,54,31],[18,65,41]]) {
      const u=x+dx*s
      line(0x254535,12*s,u,y-top*s,u,y-base*s)
      disk(0x254535,u,y-top*s,6*s)
      line(0x708149,4*s,u+2*s,y-top*s,u+2*s,y-base*s)
      line(0x254535,10*s,u,y-base*s,x,y-(base-4)*s)
    }
  }
  cactus(49,222,1.32)
  cactus(1080,214,.69)
  cactus(1227,225,1.13)
  for (const x of [0,24,85,120,275,356,503,733,784,967,1004,1112,1160,1192,1255,1279]) {
    for(let i=0;i<10;i++) poly(i%2?0x6c5c29:0x97782e,x-5,223,x+(rand()-.5)*51,221-21*rand(),x+6,223)
  }
  // Eroded strata, with broken rims and inclusions.
  rect(0x45272a,0,SURFACE,1280,480)
  for(const [y,base,edge] of [[600,0x583131,0x683733],[503,0x713a32,0x844335],[422,0x884533,0x9b5136],[323,0xa75a36,0xbc693c],[253,0xc87b42,0xe59950]]) {
    const path:number[]=[]
    for(let x=0;x<=1280;x+=16) {
      const wave= Math.sin(x/91+y)*13+Math.cos(x/47)*5+Math.sin(x/213)*16
      path.push(x,y+(y===253?0:wave)+rand()*8)
    }
    poly(edge,0,240,...path,1280,240)
    poly(base,0,240,...path.map((v,i)=>i%2?v-4-rand()*10:v),1280,240)
  }
  for(let i=0;i<1650;i++) {
    const x=rand()*1280,y=253+rand()*467,w=1+rand()**4*10
    g.fillStyle(i%3?0x361f22:0xffbb6b,.12+rand()*.16).fillEllipse(x,y,w*1.6,w*.62)
  }
  for(let i=0;i<50;i++){
    const x=rand()*1280,y=281+rand()*415,r=4+rand()*14
    const c=y<420?0x804028:0x50292a
    poly(c,x-r,y,x-r*.4,y-r*.55,x+r*.4,y-r*.6,x+r,y,x+r*.45,y+r*.32,x-r*.6,y+r*.23)
    poly(y<420?0xba6b42:0x814435,x-r,y,x-r*.4,y-r*.55,x+r*.4,y-r*.6,x+r*.07,y-r*.22)
  }
  rect(0x874528,0,240,1280,5)
  rect(0xffdc86,0,237,1280,4)
  g.generateTexture('terrain',1280,720)
  g.destroy()
  scene.add.image(0,0,'terrain').setOrigin(0)
  const ruler=scene.add.graphics()
  for(let i=0;i<20;i++) {
    const y=SURFACE+i*20
    ruler.fillStyle(0xffe6b3,i%5?.48:.9).fillRect(0,y,i%5?9:18,2)
    if(i%5===0) scene.add.text(24,y+3,i*10+' m',{font:'bold 14px monospace',color:'#ffe3ae',shadow:{offsetX:1,offsetY:1,color:'#623a24',fill:true}})
  }
}
