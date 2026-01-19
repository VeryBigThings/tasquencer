import { useState, useEffect, useRef } from 'react'
import { useQuery, useAction, useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { Button } from '@repo/ui/components/button'
import { Textarea } from '@repo/ui/components/textarea'
import { Bot, Send, Loader2, Sparkles } from 'lucide-react'

export function AIAgentSidebar() {
  const [threadId, setThreadId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [waitingForResponse, setWaitingForResponse] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const createThread = useAction(api.workflows.contracts.agent.createAgentThread)
  const sendMessage = useMutation(api.workflows.contracts.agent.sendMessageToAgent)

  // Query messages for the thread
  const messages = useQuery(
    api.workflows.contracts.agent.getThreadMessages,
    threadId ? { threadId } : 'skip',
  )

  // Check if agent is still processing
  // Agent is done when the last message is from assistant with actual text content
  useEffect(() => {
    if (!messages || messages.length === 0 || !waitingForResponse) return

    // Filter to non-tool messages
    const displayMessages = messages.filter((msg: any) => {
      const messageObj = (msg as any).message || msg
      return (messageObj as any).role !== 'tool'
    })

    if (displayMessages.length === 0) return

    const lastMsg = displayMessages[displayMessages.length - 1] as any
    const messageObj = lastMsg.message || lastMsg
    const isAssistant = messageObj.role === 'assistant'

    // Extract text content
    const rawContent = messageObj.content || ''
    let hasText = false

    if (typeof rawContent === 'string' && rawContent.trim()) {
      hasText = true
    } else if (Array.isArray(rawContent)) {
      const textParts = rawContent.filter((part: any) => part.type === 'text' && part.text?.trim())
      hasText = textParts.length > 0
    }

    // If last message is from assistant with text, agent is done
    if (isAssistant && hasText) {
      setWaitingForResponse(false)
    }
  }, [messages, waitingForResponse])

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
    if (!input.trim() || !threadId) return

    const userMessage = input
    setInput('')
    setWaitingForResponse(true) // Start waiting indicator

    try {
      // Send message (mutation) - this saves message and schedules agent response
      // Agent response will appear reactively via the messages query
      await sendMessage({ threadId, prompt: userMessage })
    } catch (error) {
      console.error('Failed to send message:', error)
      setWaitingForResponse(false)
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
            {messages && Array.isArray(messages) && messages.map((msg: any) => {
              const messageObj = msg.message || msg
              const isUser = messageObj.role === 'user'
              const isTool = messageObj.role === 'tool'

              // Skip tool messages - they're internal, not for display
              if (isTool) return null

              // Get content - handle both string and array content
              let content = ''
              const rawContent = messageObj.content || msg.text || ''

              if (typeof rawContent === 'string') {
                content = rawContent
              } else if (Array.isArray(rawContent)) {
                // Content is array of parts, extract text parts only
                content = rawContent
                  .filter((part: any) => part.type === 'text')
                  .map((part: any) => part.text)
                  .join('\n')
              }

              // Skip empty messages
              if (!content || content.trim() === '') return null

              return (
                <div
                  key={msg._id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-lg p-3 ${
                      isUser
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 dark:bg-gray-800'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex items-center gap-2 mb-2">
                        <Bot className="w-4 h-4 text-primary" />
                        <span className="text-xs font-medium text-muted-foreground">
                          Assistant
                        </span>
                      </div>
                    )}
                    <div className="text-sm whitespace-pre-wrap break-words">
                      {content}
                    </div>
                  </div>
                </div>
              )
            })}
            {/* Show thinking indicator while waiting for response */}
            {waitingForResponse && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-lg p-3 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span className="text-sm text-muted-foreground">Agent is thinking...</span>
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
            />
            <Button
              onClick={handleSend}
              disabled={!input.trim()}
              size="icon"
              className="h-[60px]"
            >
              <Send className="w-4 h-4" />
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
