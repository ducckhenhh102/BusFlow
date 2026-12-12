export type ChatbotIntent = 'SCHEDULE' | 'PRICE' | 'POLICY' | 'ESCALATE_CSKH' | 'UNKNOWN';

export interface ChatbotResponse {
  reply: string;
  intent: ChatbotIntent;
  links?: Array<{ label: string; href: string }>;
  escalated: boolean;
}

export interface AiAssistantAdapter {
  classifyIntent(message: string): ChatbotIntent;
}

export class RuleGroundedChatbotAdapter implements AiAssistantAdapter {
  classifyIntent(message: string): ChatbotIntent {
    const q = message.toLowerCase();
    if (/(hủy vé|huy ve|hoàn tiền|hoan tien|đổi vé|doi ve|khiếu nại|cskh|nhân viên|cancel|refund)/.test(q)) {
      return 'ESCALATE_CSKH';
    }
    if (/(chính sách|chinh sach|quy định|quy dinh|phí hủy|phi huy|điểm thưởng|policy)/.test(q)) {
      return 'POLICY';
    }
    if (/(giá|gia|vé|ve|chuyến|chuyen|lịch|lich|đi|di|tuyến|tuyen|xe)/.test(q)) {
      return 'SCHEDULE';
    }
    return 'UNKNOWN';
  }
}
