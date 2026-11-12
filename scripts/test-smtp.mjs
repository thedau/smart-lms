import {createServer} from 'node:net';
// Test-only loopback SMTP sink. It never relays mail or contacts another host.
export async function startSmtpSink(){
 const messages=[],connections=new Set(),server=createServer(socket=>{
  connections.add(socket);socket.on('close',()=>connections.delete(socket));socket.setEncoding('utf8');socket.write('220 localhost SMTP test sink\r\n');let buffer='',data=false,body='';
  socket.on('data',chunk=>{buffer+=chunk;while(buffer.includes('\r\n')){const at=buffer.indexOf('\r\n'),line=buffer.slice(0,at);buffer=buffer.slice(at+2);
   if(data){if(line==='.') {messages.push(body);body='';data=false;socket.write('250 Accepted locally\r\n');}else body+=(line.startsWith('..')?line.slice(1):line)+'\r\n';continue;}
   if(/^EHLO|^HELO/i.test(line))socket.write('250-localhost\r\n250 8BITMIME\r\n');else if(/^DATA/i.test(line)){data=true;socket.write('354 End with dot\r\n');}else if(/^QUIT/i.test(line)){socket.end('221 Goodbye\r\n');}else socket.write('250 OK\r\n');
  }});
 });await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done);});
 return {messages,port:server.address().port,close:async()=>{for(const socket of connections)socket.destroy();await new Promise(done=>server.close(done));}};
}
