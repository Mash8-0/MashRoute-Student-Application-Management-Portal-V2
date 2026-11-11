const fs=require('node:fs'),path=require('node:path');
const required=['DATABASE_URL','JWT_SECRET','JWT_REFRESH_SECRET','PAYMENT_ACCOUNT_ENCRYPTION_KEY','UPLOADS_ROOT'];
const missing=required.filter(k=>!process.env[k]);
const root=path.resolve(__dirname,'../..'),uploads=process.env.UPLOADS_ROOT;
if(missing.length||!uploads||!path.isAbsolute(uploads)||path.resolve(uploads).startsWith(root+path.sep)){console.error('Preflight failed: required settings or external persistent storage missing. Secret values omitted.');process.exit(1);}
if(['OUTBOUND_MESSAGING_ENABLED','NOTIFICATION_WORKER_ENABLED','STORAGE_SYNC_WORKER_ENABLED'].some(key=>process.env[key]==='true')){console.error('Pause outbound messaging, notification and storage workers for migration and backlog review.');process.exit(1);}
fs.mkdirSync(uploads,{recursive:true,mode:0o700});fs.accessSync(uploads,fs.constants.R_OK|fs.constants.W_OK);
console.log(JSON.stringify({node:process.version,persistentStorage:true,outboundPaused:true,notice:'Operator must verify the existing payment-account encryption key and restore evidence. No secret has been replaced.'}));
