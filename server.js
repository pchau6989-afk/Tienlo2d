const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,HTML=path.join(__dirname,'index.html');
const srv=http.createServer((q,r)=>{
  if(q.url==='/healthz'){r.end('ok');return}
  fs.readFile(HTML,(e,d)=>{if(e){r.writeHead(500);return r.end('missing index.html')}
    r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});r.end(d)})});
const wss=new WebSocketServer({server:srv,path:'/ws',maxPayload:4096});
const rooms=new Map();let seq=0;
const send=(c,s)=>{if(c.ws.readyState===1)c.ws.send(s)};
wss.on('connection',(ws,req)=>{
  const u=new URL(req.url,'http://x');
  const rn=(u.searchParams.get('room')||'chung').toLowerCase().replace(/[^a-z0-9_.-]/g,'').slice(0,40)||'chung';
  let room=rooms.get(rn);if(!room){room={peers:new Map(),dirty:0};rooms.set(rn,room)}
  if(room.peers.size>=60){ws.close();return}
  const id='p'+(++seq).toString(36),me={ws,p:{},last:0};room.peers.set(id,me);ws.isAlive=true;
  ws.on('pong',()=>ws.isAlive=true);
  ws.send(JSON.stringify({t:'hi',id}));
  ws.on('message',raw=>{
    let m;try{m=JSON.parse(raw)}catch(e){return}
    if(!m||typeof m!=='object')return;
    if(m.t==='p'&&m.d&&typeof m.d==='object'){
      const p={};for(const k of ['x','y','d','l','f','m'])if(Number.isFinite(m.d[k]))p[k]=m.d[k];
      p.n=typeof m.d.n==='string'?m.d.n.slice(0,14):'';me.p=p;room.dirty=1;
    }else if(m.t==='e'&&(m.k==='chat'||m.k==='atk')){
      const now=Date.now();if(now-me.last<150)return;me.last=now;const d=m.d||{};let out;
      if(m.k==='chat')out={n:String(d.n||'').slice(0,14),t:String(d.t||'').slice(0,60)};
      else{out={x:+d.x,y:+d.y,vx:+d.vx,vy:+d.vy};if(!Object.values(out).every(Number.isFinite))return}
      const s=JSON.stringify({t:'e',k:m.k,d:out,id});for(const c of room.peers.values())send(c,s);
    }
  });
  ws.on('close',()=>{room.peers.delete(id);room.dirty=1;if(!room.peers.size&&rooms.get(rn)===room)rooms.delete(rn)});
  ws.on('error',()=>{});
});
setInterval(()=>{for(const r of rooms.values())if(r.dirty){r.dirty=0;const p={};for(const [i,c] of r.peers)p[i]=c.p;const s=JSON.stringify({t:'ps',p});for(const c of r.peers.values())send(c,s)}},100);
setInterval(()=>{for(const ws of wss.clients){if(!ws.isAlive){ws.terminate();continue}ws.isAlive=false;ws.ping()}},30000);
srv.listen(PORT,()=>console.log('Tien Lo dang chay tai cong '+PORT));
