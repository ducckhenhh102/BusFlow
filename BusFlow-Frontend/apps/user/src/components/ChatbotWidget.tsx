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
    { sender: 'bot', text: 'Kính chào quý khách. Bộ phận hỗ trợ BusFlow có thể giúp gì về lịch trình, giá vé hoặc chính sách đổi trả?' },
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
        { sender: 'bot', text: 'Hệ thống đang bận, quý khách vui lòng thử lại hoặc gọi tổng đài 1900 6067.' },
      ]);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <div className="w-80 sm:w-96 bg-white rounded-xl border border-[#E6E2D8] shadow-2xl flex flex-col overflow-hidden">
          <div className="bg-[#14171F] text-white px-4 py-3.5 flex items-center justify-between border-b border-[#B58A4A]/30">
            <div>
              <div className="text-sm font-semibold">Hỗ trợ hành khách</div>
              <div className="text-[11px] text-[#D4AF6A]">BusFlow Concierge · 1900 6067</div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-md hover:bg-white/10 flex items-center justify-center text-sm"
            >
              ✕
            </button>
          </div>
          <div className="p-3.5 h-80 overflow-y-auto space-y-2.5 text-xs bg-[#FAF9F6]">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`p-3 rounded-lg leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-[#14171F] text-white ml-8'
                    : 'bg-white text-stone-800 mr-6 border border-[#E6E2D8]'
                }`}
              >
                <div className="whitespace-pre-line">{m.text}</div>
                {m.links && m.links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.links.map((l) => (
                      <Link key={l.href} to={l.href} className="underline font-semibold text-[#9A7136]">
                        {l.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={send} className="border-t border-[#E6E2D8] bg-white p-2.5 flex gap-2">
            <input
              placeholder="Nhập nội dung cần hỗ trợ..."
              className="flex-1 border border-[#E6E2D8] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#B58A4A]"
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
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#14171F] hover:bg-[#232836] text-white border border-[#B58A4A]/50 text-xs font-semibold uppercase tracking-wider shadow-lg transition-colors"
        >
          Hỗ trợ trực tuyến
        </button>
      )}
    </div>
  );
}
