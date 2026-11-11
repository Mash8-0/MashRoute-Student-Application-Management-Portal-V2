import { LoadingState } from "../ui/loading";
import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
export function isPrivateFile(url) { return typeof url === 'string' && (url.includes('/uploads/') || /^https:\/\/(drive\.google\.com|www\.googleapis\.com)\//.test(url)); }
export function usePrivateFile(src) {
  const { user } = useAuthStore();
  const scope = `${user?.tenantId || user?.tenant?.id || ''}:${user?.id || ''}:${user?.role || ''}`;
  const key = `${scope}:${src || ''}`;
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!src || !isPrivateFile(src)) return;
    let active = true, blob;
    const controller = new AbortController();
    api.get('/files', { params: { url: src }, responseType: 'blob', signal: controller.signal }).then(response => {
      if (!active) return;
      blob = URL.createObjectURL(response.data);
      setResult({ key, url: blob, error: '' });
    }).catch(() => {
      if (active) setResult({ key, url: '', error: 'File is unavailable or you do not have access.' });
    });
    return () => { active = false; controller.abort(); if (blob) URL.revokeObjectURL(blob); };
  }, [src, key]);
  if (!isPrivateFile(src)) return { url: src || '', error: '' };
  return result?.key === key ? result : { url: '', error: '' };
}
export default function PrivatePreview({src,srcDoc,title,className}){const {url,error}=usePrivateFile(src);if(srcDoc)return <iframe srcDoc={srcDoc} title={title||'Email preview'} className={className} sandbox=""/>;if(error)return <p role="alert" className="p-4">{error}</p>;if(!url)return <LoadingState label="Loading secure preview…" className="p-4" />;return <iframe src={url} title={title||'Document preview'} className={className} sandbox="allow-same-origin"/>;}
export async function downloadPrivateFile(url,name='document') {const r=await api.get('/files',{params:{url},responseType:'blob'});const blob=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=blob;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(blob),1000);}
