import { useState, useEffect, useRef } from 'react'
import { useQuery, useAction } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { Button } from '@repo/ui/components/button'
import { Textarea } from '@repo/ui/components/textarea'
import { Bot, Send, Loader2, Sparkles } from 'lucide-react'

export function AIAgentSidebar() {
  const [threadId, setThreadId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const createThread = useAction(api.workflows.contracts.agent.createAgentThread)
  const sendMessage = useAction(api.workflows.contracts.agent.sendMessageToAgent)

  // Query messages for the thread
  const messages = useQuery(
    api.workflows.contracts.agent.getThreadMessages,
    threadId ? { threadId } : 'skip',
  )

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleStartChat = async () => {
    try {
      const result = await createThread()
      setThreadId(result.threadId)
    } catch (error) {
      console.error('Failed to create thread:', error)
    }
  }

  const handleSend = async () => {
    if (!input.trim() || !threadId || loading) return

    const userMessage = input
    setInput('')
    setLoading(true)

    try {
      await sendMessage({ threadId, prompt: userMessage })
    } catch (error) {
      console.error('Failed to send message:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-full bg-background">
      <div className="p-4 border-b bg-muted/30">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          <h2 className="font-semibold">Contracts Assistant</h2>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          AI agent with workflow automation
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {!threadId ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <Bot className="w-16 h-16 mb-4 text-muted-foreground/50" />
            <h3 className="font-semibold mb-2">AI Contracts Assistant</h3>
            <p className="text-sm text-muted-foreground mb-6">
              Chat with AI to manage your contracts workflow. I can help you check
              status, claim tasks, and complete workflow steps.
            </p>
            <Button onClick={handleStartChat} size="lg" className="gap-2">
              <Sparkles className="w-4 h-4" />
              Start Conversation
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {messages && Array.isArray(messages) && messages.map((msg: any) => (
              <div
                key={msg._id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg p-3 ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-2 mb-2">
                      <Bot className="w-4 h-4 text-primary" />
                      <span className="text-xs font-medium text-muted-foreground">
                        Assistant
                      </span>
                    </div>
                  )}
                  <div className="text-sm whitespace-pre-wrap break-words">
                    {msg.content || msg.text}
                  </div>
                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-border/50">
                      <p className="text-xs text-muted-foreground">
                        Used tools: {msg.toolCalls.map((t: any) => t.toolName).join(', ')}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-lg p-3 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span className="text-sm text-muted-foreground">Thinking...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {threadId && (
        <div className="p-4 border-t bg-muted/30">
          <div className="flex gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              placeholder="Ask me about contracts..."
              className="resize-none min-h-[60px]"
              rows={2}
              disabled={loading}
            />
            <Button
              onClick={handleSend}
              disabled={loading || !input.trim()}
              size="icon"
              className="h-[60px]"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Press Enter to send, Shift+Enter for new line
          </p>
        </div>
      )}
    </div>
  )
}
