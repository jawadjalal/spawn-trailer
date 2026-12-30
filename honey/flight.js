// One simulation and renderer, shared by the Spawn component and the local playtest.
export function flight(c, rules) {
  const {PI, sin, cos, min, max} = Math
  const tau = 2*PI, ink = "#351f35", dusk = rules.shield
  let y, vy, distance, score, lives, shield, active, over, hurt, objects, particles
  let time = 0, count = 0, path = []
  function reset(){
    time = distance = vy = score = count = hurt = 0
    y = 292
    active = over = false
    lives = 3
    shield = rules.shield
    path = Array(52).fill(y)
    particles = []
    objects = []
    for(let i=0;i<15;i++) add()
  }
  function add(){
    const row = [250,201,230,347,302,256,290,173,343,300,362,233]
    objects.push({x:201+count*111,y:row[count%12],thorn:count%4===3,seed:count++})
  }
  reset()
  function hop(){
    if(over) reset()
    active = true
    vy = -rules.lift
  }
  function tick(dt){
    dt = min(.055,dt)
    time += dt
    if(!active){ if(!over) y=292+10*sin(time*3); return }
    hurt = max(0,hurt-dt)
    vy += rules.gravity*dt
    y += vy*dt
    distance += rules.speed*dt
    if (y < 52){ y=52; vy=65 }
    if (y>486){ y=485; vy=-420; hit() }
    for(const o of objects){
      const dx = o.x-distance
      if(o.gone || Math.hypot(dx,o.y-y) > (o.thorn?54:58)) continue
      o.gone = true
      if(o.thorn) hit()
      else score++
      for(let i=0;i<12;i++) particles.push({x:dx,y:o.y,dx:cos(i*2.4)*160,dy:sin(i*2.4)*160-50,life:.48})
    }
    for(const p of particles){p.life-=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=350*dt}
    particles=particles.filter(p=>p.life>0)
    if(objects[0].x<distance-1650){ objects.shift();add() }
    path.unshift(y);path.pop()
  }
  function hit(){
    if(hurt) return
    hurt=1
    if(shield) shield=false
    else if(!--lives){ active=false; over=true }
  }
  function paint(color,line,width=3){
    c.fillStyle=color;c.fill()
    if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke()}
  }
  function oval(x,y,w,h,color,line,width,angle=0){
    c.beginPath();c.ellipse(x,y,w,h,angle,0,tau);paint(color,line,width)
  }
  function stroke(color,width,...points){
    c.beginPath();c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function grad(y1,y2,...colors){
    const g=c.createLinearGradient(0,y1,0,y2)
    colors.forEach((k,i)=>g.addColorStop(i/(colors.length-1),k))
    return g
  }
  function star(x,y,r,n,color,line,width=3,inner=.56){
    c.beginPath()
    for(let i=0;i<2*n;i++){
      const a=i*PI/n, d=i%2?r*inner:r
      c.lineTo(x+sin(a)*d,y-cos(a)*d)
    }
    c.closePath();paint(color,line,width)
  }
  function flower(x,y,s,hue){
    c.save();c.translate(x,y);c.scale(s,s)
    stroke("#208851",5,0,0,2,48)
    oval(11,24,14,6,"#29a855",null,0,-.55)
    for(let i=0;i<6;i++){
      c.rotate(tau/6);oval(0,11,7.7,10,hue)
    }
    oval(0,0,9,9,"#ffac23","#fff096",2)
    c.restore()
  }
  function meadow(w){
    c.fillStyle=dusk?grad(0,460,"#8265ee","#ee99f9","#ffcf99"):grad(0,440,"#50bdff","#80e3ff","#fff7cf")
    c.fillRect(0,0,w,600)
    const sx=w*.76, sy=131
    for(let i=3;i;i--)oval(sx,sy,48+i*17,48+i*17,"#fffac423")
    oval(sx,sy,51,51,"#fff9b0","#fffde1",5)
    if(dusk)oval(sx-18,sy-15,44,44,"#b57ef1")
    for(let i=0;i<34;i++)star((i*263+40)%1091,54+((i*139)%308),4+4*sin(i+time*2),4,"#ffffffb8",null,0,.28)
    for(let i=-1;i<w/330+2;i++){
      const x=i*330+95-(distance*.09)%330, h=158+53*sin(i*7+Math.floor(distance*.09/330)*7)
      const cloud=dusk?"#ffe4f1":"#fff"
      for(let j=1;j>=0;j--){
        const col=j?(dusk?"#ffbfde":"#d5f7ff"):cloud, b=h+10*j
        oval(x,b,122,21,col);oval(x-51,b-17,43,31,col)
        oval(x,b-33,50,50,col);oval(x+53,b-15,36,29,col)
      }
    }
    for(let l=0;l<3;l++){
      let d=distance*(.13+l*.13), offset=d%218
      for(let i=-1;i<w/218+2;i++){
        const x=i*218-offset, h=175+58*cos((i+Math.floor(d/218))*4+l)
        const col=(dusk?["#b483db","#805bc6","#6447ad"]:["#78daba","#42c8a2","#1eaf87"])[l]
        oval(x,570+42*l,161,h+48,col)
        oval(x-32,570+42*l-h-8,10,18,"#ffffff35",null,0,.65)
      }
    }
    for(let i=-1;i<w/85+2;i++){
      const x=i*85-distance*.65%85, h=498+17*sin((i+Math.floor(distance*.65/85))*4)
      oval(x,h+68,90,75,dusk?"#694693":"#31a74c")
      oval(x,h+40,74,57,dusk?"#ad6dd5":"#8be847")
    }
    c.fillStyle=dusk?"#534093":"#42b849";c.fillRect(0,532,w,68)
    for(let i=-1;i<w/43+2;i++){
      const x=i*43-distance%43, k=i+Math.floor(distance/43)
      oval(x,567+12*sin(k),49,35,dusk?"#392e79":"#168755")
      flower(x+13,523+31*sin(k*14),.65+.45*cos(k*4),["#fffef0","#ff7aa8","#fff8df","#ffbc22"][Math.abs(k)%4])
      oval(x,601,37,28,dusk?"#2f2661":"#0b754f")
    }
  }
  function bee(x){
    if(rules.rainbow){
      const colors=["#ff5887","#ff9d36","#ffeb45","#62ed91","#4ab7ff","#ba78ff"]
      for(let j=0;j<6;j++){
        c.beginPath()
        for(let i=0;i<54;i++)c.lineTo(x-i*9,(active?path[min(i,51)]:y)+10*(j-2.5)+11*sin(time*5-i*.36))
        c.lineWidth=11;c.strokeStyle=colors[j];c.stroke()
      }
      for(let i=0;i<12;i++)star(x-58-i*20,y+sin(i*14+time)*36,5+i%4,4,"white")
    }
    c.save();c.translate(x,y)
    if(shield){
      oval(0,0,91,91,grad(-90,90,"#defbffab","#66caff55","#44a6fead"),"#ebffff",6)
      oval(0,0,84,84,"#a4faff33","#65faff",5)
      oval(-50,-55,21,7,"white",null,0,-.79);oval(-68,-31,5,6,"#fff")
      star(66,51,17,4,"#fff")
    }
    if(hurt>0 && Math.floor(hurt*10)%2)c.globalAlpha=.48
    c.rotate(active?max(-.38,min(.45,vy/1100)):-.08)
    c.scale(1.15,1.15)
    for(const dx of [1,-1]){
      stroke(ink,4,19+dx*10,-24,21+dx*17,-50)
      oval(21+dx*17,-50,5,5,ink)
    }
    for(let i=0;i<2;i++){
      const flap=sin(time*24)*.34
      oval(-19-i*12,-37+i*7,16,30,"#dbfbff",ink,4,-.35-i*.57+flap)
    }
    star(-48,6,15,3,ink)
    oval(0,0,49,36,grad(-36,36,"#fff885","#ffdd2d","#ff941c"),ink,5)
    c.save();c.clip()
    for(let i=-45;i<0;i+=22)oval(i,0,7,42,ink,null,0,.08)
    c.restore()
    for(const i of [9,37]){
      oval(i,0,5,8,ink);oval(i-1,-3,1.6,2,"white")
      oval(i-3,12,6,3.8,"#ff8672")
    }
    c.beginPath();c.arc(23,6,6,.14,PI-.14);c.strokeStyle=ink;c.lineWidth=3;c.stroke()
    c.restore()
  }
  function draw(){
    c.save()
    const w=c.canvas.width*600/c.canvas.height, x=min(w*.307,340)
    c.scale(c.canvas.height/600,c.canvas.height/600)
    c.lineCap=c.lineJoin="round"
    meadow(w)
    for(const o of objects){
      const a=x+o.x-distance,b=o.y+6*sin(time*3+o.seed)
      if(o.gone || a>w+50 || a< -50)continue
      if(o.thorn){
        star(a,b,47,10,"#46275a",ink,4,.69)
        oval(a,b,30,29,grad(b-30,b+30,"#824289","#331e47"),ink)
        for(const k of [-1,1]){
          oval(a+k*11,b,6,8,"#fff");oval(a+k*11-3,b,3,5,ink)
          stroke(ink,5,a+k*5,b-5,a+k*20,b-12)
        }
      }else{
        oval(a,b,31,31,"#fff49650")
        star(a,b,27,5,"#ffae12","#ae560d",6,.61)
        star(a,b-3,24,5,"#ffdf24","#fff7a1",4,.59)
        star(a-7,b-8,7,4,"#fff")
      }
    }
    bee(x)
    for(const p of particles)star(x+p.x,p.y,p.life*24,4,"#fff395")
    c.fillStyle="#25183093"
    c.beginPath();c.roundRect(26,24,125,55,28);c.fill()
    star(57,51,20,5,"#ffdf27","#fff1a5",3)
    c.font="bold 32px sans-serif";c.fillStyle="white";c.textAlign="center"
    c.fillText(String(score).padStart(2,"0"),106,63)
    for(let i=0;i<3;i++){
      c.save();c.translate(w-53-i*49,51);c.beginPath();c.moveTo(0,18)
      c.bezierCurveTo(-41,-8,-11,-28,0,-13);c.bezierCurveTo(11,-28,41,-8,0,18)
      paint(i<lives?"#ff4c76":"#66557588","#fff",4);c.restore()
    }
    if(over){
      c.fillStyle="#251830d9";c.fillRect(0,228,w,144)
      c.fillStyle="white";c.fillText(score+" stars",w/2,288);c.fillText("Tap to retry",w/2,333)
    }
    c.restore()
  }
  return {tick,hop,draw,reset}
}
