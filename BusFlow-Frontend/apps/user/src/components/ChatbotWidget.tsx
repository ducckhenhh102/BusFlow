import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, Button } from '@busflow/ui';

interface ChatMsg {
  sender: 'user' | 'bot';
  text: string;
  links?: Array<{ label: string; href: string }>;
}

export function ChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([
    { sender: 'bot', text: 'Xin chào! Tôi là trợ lý BusFlow 24/7. Bạn cần tra cứu chuyến xe, giá vé hay chính sách đổi/hủy?' },
  ]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setMessages((prev) => [...prev, { sender: 'user', text }]);
    setInput('');
    try {
      const res = await apiClient.post('/api/v1/chatbot/message', { message: text });
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: res.data.reply, links: res.data.links },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: 'Hệ thống đang bận, vui lòng thử lại hoặc liên hệ hotline 1900-6067.' },
      ]);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <div className="w-80 sm:w-96 bg-white rounded-2xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden">
          <div className="bg-gradient-to-r from-slate-900 to-blue-800 text-white px-4 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <div>
                <div className="text-sm font-bold leading-none">Trợ lý BusFlow 24/7</div>
                <div className="text-[11px] text-sky-200 mt-0.5">Phản hồi tức thì</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-sm transition-colors"
            >
              ✕
            </button>
          </div>
          <div className="p-3.5 h-80 overflow-y-auto space-y-2.5 text-xs bg-slate-50/70">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`p-3 rounded-2xl leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-blue-600 text-white ml-8 rounded-br-sm'
                    : 'bg-white text-slate-800 mr-6 border border-slate-200/80 rounded-bl-sm shadow-xs'
                }`}
              >
                <div className="whitespace-pre-line">{m.text}</div>
                {m.links && m.links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.links.map((l) => (
                      <Link key={l.href} to={l.href} className="underline font-bold text-blue-600">
                        {l.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={send} className="border-t border-slate-200/80 bg-white p-2.5 flex gap-2">
            <input
              placeholder="Nhập câu hỏi về chuyến xe, giá vé..."
              className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <Button type="submit" className="px-3.5 py-2 text-xs">Gửi</Button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-bold shadow-xl shadow-blue-600/30 transition-all hover:scale-105"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
          Trợ lý AI 24/7
        </button>
      )}
    </div>
  );
}
