import { ChatPanel } from "@/components/chat/ChatPanel";
import { PageHeader } from "@/components/layout/States";

export function StudentMessages() {
  return (
    <div>
      <PageHeader title="Messages" description="Chat with your teachers. Only you and the teacher in a conversation can read it." />
      <ChatPanel accent="teal" emptyHint="Choose a teacher on the left to start chatting." />
    </div>
  );
}
