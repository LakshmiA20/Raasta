import type {
  GeneratedTask,
  TaskConversationHistory,
  TaskConversationMessage,
  TaskConversationState,
} from '../types'

const MAX_TASK_CONVERSATION_MESSAGES = 40

export class TaskConversationStore {
  private readonly conversations = new Map<GeneratedTask['id'], TaskConversationHistory>()

  getMessages(taskId: GeneratedTask['id']): TaskConversationHistory {
    return (this.conversations.get(taskId) ?? []).map((message) => ({ ...message }))
  }

  getState(taskId: GeneratedTask['id']): TaskConversationState {
    return { taskId, messages: this.getMessages(taskId) }
  }

  appendUserMessage(taskId: GeneratedTask['id'], text: string): void {
    this.appendMessage(taskId, 'user', text)
  }

  appendAssistantMessage(taskId: GeneratedTask['id'], text: string): void {
    this.appendMessage(taskId, 'assistant', text)
  }

  clearConversation(taskId: GeneratedTask['id']): void {
    this.conversations.delete(taskId)
  }

  private appendMessage(taskId: GeneratedTask['id'], role: TaskConversationMessage['role'], text: string): void {
    const messages = this.conversations.get(taskId) ?? []
    this.conversations.set(taskId, [...messages, { taskId, role, text }].slice(-MAX_TASK_CONVERSATION_MESSAGES))
  }
}
