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
    { sender: 'bot', text: 'Xin chào! BusFlow có thể hỗ trợ gì cho bạn về lịch chạy, giá vé hoặc đổi trả vé?' },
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
        { sender: 'bot', text: 'Hệ thống đang bận, bạn vui lòng thử lại hoặc gọi tổng đài 1900 6067.' },
      ]);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <div className="w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl flex flex-col overflow-hidden">
          <div className="bg-sky-600 text-white px-4 py-3.5 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Hỗ trợ trực tuyến</div>
              <div className="text-[11px] text-sky-100">Tổng đài BusFlow · 1900 6067</div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-sm"
            >
              ✕
            </button>
          </div>
          <div className="p-3.5 h-80 overflow-y-auto space-y-2.5 text-xs bg-slate-50/70">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`p-3 rounded-xl leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-sky-600 text-white ml-8'
                    : 'bg-white text-slate-700 mr-6 border border-slate-200/80'
                }`}
              >
                <div className="whitespace-pre-line">{m.text}</div>
                {m.links && m.links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.links.map((l) => (
                      <Link key={l.href} to={l.href} className="underline font-semibold text-sky-700">
                        {l.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={send} className="border-t border-slate-200 bg-white p-2.5 flex gap-2">
            <input
              placeholder="Nhập câu hỏi của bạn..."
              className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <Button type="submit" variant="primary" className="px-3.5 py-2 text-xs">Gửi</Button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold shadow-md transition-colors"
        >
          Hỗ trợ trực tuyến
        </button>
      )}
    </div>
  );
}
