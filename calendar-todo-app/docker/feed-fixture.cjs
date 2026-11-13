const http=require('node:http');
const base='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:native-holiday\r\nSUMMARY:Native holiday\r\nDTSTART;VALUE=DATE:20261004\r\n';
http.createServer((request,response)=>{
 response.writeHead(200,{'content-type':'text/calendar'});
 response.end(base+(request.url==='/unsupported.ics'?'RRULE:FREQ=DAILY\r\n':'')+'END:VEVENT\r\nEND:VCALENDAR\r\n');
}).listen(18765,'127.0.0.1');
