import { ChatPanel } from "@/components/chat/ChatPanel";
import { PageHeader } from "@/components/layout/States";

export function Messages() {
  return (
    <div>
      <PageHeader
        title="Messages"
        description="Talk directly with students who have an account. Keep messages supportive. Risk scores stay on the staff side and are never shared in chat automatically."
      />
      <ChatPanel accent="indigo" emptyHint="Choose a student on the left to see your conversation, or open a student profile and press Message." />
    </div>
  );
}
