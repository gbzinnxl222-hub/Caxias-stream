const express=require('express'),http=require('http'),{Server}=require('socket.io'),path=require('path');
const app=express(),server=http.createServer(app),io=new Server(server),PORT=process.env.PORT||3000;
app.use(express.static(path.join(__dirname,'public')));
const rooms=new Map();
function state(code){if(!rooms.has(code))rooms.set(code,{host:null,viewers:new Set()});return rooms.get(code)}
io.on('connection',s=>{
 s.on('join-room',({room,role})=>{
  room=String(room||'').toUpperCase();
  if(!/^[A-Z0-9]{5,8}$/.test(room)||!['host','viewer'].includes(role))return s.emit('app-error','Código inválido.');
  const r=state(room);if(role==='host'&&r.host&&r.host!==s.id)return s.emit('app-error','Já existe um transmissor nesta sala.');
  s.data.room=room;s.data.role=role;s.join(room);
  if(role==='host'){r.host=s.id;s.emit('joined',{role,room,viewers:r.viewers.size});for(const id of r.viewers)s.emit('viewer-joined',{viewerId:id});s.to(room).emit('host-available')}
  else{r.viewers.add(s.id);s.emit('joined',{role,room,hostOnline:!!r.host});if(r.host)io.to(r.host).emit('viewer-joined',{viewerId:s.id})}
 });
 s.on('signal',({to,payload})=>{const target=io.sockets.sockets.get(to);if(target&&target.data.room===s.data.room)target.emit('signal',{from:s.id,payload})});
 s.on('disconnect',()=>{const room=s.data.room;if(!room||!rooms.has(room))return;const r=rooms.get(room);if(s.data.role==='host'&&r.host===s.id){r.host=null;io.to(room).emit('host-left')}else{r.viewers.delete(s.id);if(r.host)io.to(r.host).emit('viewer-left',{viewerId:s.id})}if(!r.host&&!r.viewers.size)rooms.delete(room)});
});
server.listen(PORT,()=>console.log('Caxias Stream na porta '+PORT));
