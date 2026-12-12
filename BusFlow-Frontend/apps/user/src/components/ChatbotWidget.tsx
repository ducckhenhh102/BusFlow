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
    { sender: 'bot', text: 'Xin chào! Tôi là trợ lý BusFlow 24/7. Bạn cần tra cứu chuyến xe, giá vé hay chính sách?' },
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
    <div className="fixed bottom-4 right-4 z-50">
      {open ? (
        <div className="w-80 bg-white rounded-xl border shadow-xl flex flex-col overflow-hidden">
          <div className="bg-blue-700 text-white px-4 py-2.5 flex items-center justify-between text-sm font-semibold">
            <span>Trợ lý BusFlow 24/7</span>
            <button type="button" onClick={() => setOpen(false)}>✕</button>
          </div>
          <div className="p-3 h-72 overflow-y-auto space-y-2 text-xs">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`p-2 rounded-lg ${
                  m.sender === 'user' ? 'bg-blue-600 text-white ml-8' : 'bg-slate-100 text-slate-800 mr-6'
                }`}
              >
                <div className="whitespace-pre-line">{m.text}</div>
                {m.links && m.links.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {m.links.map((l) => (
                      <Link key={l.href} to={l.href} className="underline font-semibold text-blue-700">
                        {l.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={send} className="border-t p-2 flex gap-2">
            <input
              placeholder="Nhập câu hỏi..."
              className="flex-1 border rounded px-2 py-1 text-xs"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <Button type="submit">Gửi</Button>
          </form>
        </div>
      ) : (
        <Button onClick={() => setOpen(true)}>Trợ lý AI 24/7</Button>
      )}
    </div>
  );
}
