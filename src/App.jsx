
import { useState, useRef, useEffect } from "react";
import "./App.css";

const API_URL = "https://tsmk-ai.onrender.com/api/chat";
const NAME_STORAGE_KEY = "tsmk_ai_conversation_name";

// Detect clear assistant-name change commands.
function extractNewName(text) {
  const patterns = [
    /(?:change|rename|set)\s+(?:your\s+)?name\s+(?:to|as)\s+(.+)/i,
    /(?:call yourself|call you)\s+(.+)/i,
    /your name is\s+(.+)/i,
    /(?:உன்|உங்கள்|உங்க)\s*பெயரை\s*(.+?)\s*(?:என்று|னு)\s*(?:மாற்று|வைத்துக்கொள்|வச்சுக்கோ|வை)/i,
    /(?:இனிமேல்|இனிமே|இனிமேற்கொண்டு)\s*(?:உன்|உங்கள்|உங்க)?\s*பெயர்\s*(.+)/i,
    /(?:உன்|உங்க)\s*பெயர்\s*(.+?)\s*(?:னு|என்று)\s*(?:வச்சுக்கோ|வைத்துக்கோ|மாத்து|மாற்று)/i,
    /(?:un|unga)\s+peru\s+(.+?)\s+(?:nu|nnu)\s+(?:mathu|maathu|vechuko|vachuko|vaichuko|vai)/i,
    /(?:ini|inime|inimel)\s+(?:un\s+)?(?:name|peru)\s+(.+?)\s+(?:nu|nnu)\s+(?:vechuko|vachuko|irukanum)/i,
    /(?:ini|inime|inimel)\s+un\s+name\s+(.+)/i
  ];

  for (const pattern of patterns) {
    const match = text.trim().match(pattern);

    if (match?.[1]) {
      const name = match[1]
        .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
        .replace(/[.!?]+$/, "")
        .trim();

      if (
        name &&
        name.length <= 30 &&
        !/[<>]/.test(name) &&
        !/^(என்ன|எப்படி|what|why|how)\b/i.test(name)
      ) {
        return name;
      }
    }
  }

  return null;
}

function App() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);

  // Conversational AI name is saved in this browser.
  const [assistantName, setAssistantName] = useState(() => {
    try {
      return localStorage.getItem(NAME_STORAGE_KEY) || "TSMK AI";
    } catch {
      return "TSMK AI";
    }
  });

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const sendingRef = useRef(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [messages, isSending]);

  function updateAssistantName(newName) {
    const cleanName = newName.trim();

    if (!cleanName || cleanName.length > 30) {
      return false;
    }

    try {
      localStorage.setItem(NAME_STORAGE_KEY, cleanName);
      setAssistantName(cleanName);
      return true;
    } catch (error) {
      console.error("Name save error:", error);
      return false;
    }
  }

  async function sendMessage() {
    const text = message.trim();

    if (!text || sendingRef.current) return;

    sendingRef.current = true;
    setIsSending(true);
    setMessage("");

    const history = messages
      .filter(
        (item) =>
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string" &&
          !item.isError
      )
      .slice(-20)
      .map(({ role, content }) => ({ role, content }));

    setMessages((prev) => [
      ...prev,
      { role: "user", content: text }
    ]);

    // Handle name changes locally without using web-search credits.
    const requestedName = extractNewName(text);

    if (requestedName) {
      const changed = updateAssistantName(requestedName);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: changed
            ? `சரி! இனிமேல் என் பெயர் ${requestedName}. இந்தப் பெயர் இந்த browser-ல் சேமிக்கப்பட்டுவிட்டது.`
            : "மன்னிக்கவும், பெயரைச் சேமிக்க முடியவில்லை. மீண்டும் முயற்சி செய்."
        }
      ]);

      sendingRef.current = false;
      setIsSending(false);
      inputRef.current?.focus();
      return;
    }

    try {
      const controller = new AbortController();

      const timeout = setTimeout(() => {
        controller.abort();
      }, 60000);

      let response;

      try {
        response = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            message: text,
            history,
            useWeb: true,
            assistantName
          }),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Server request failed.");
      }

      if (
        data.success === false ||
        typeof data.reply !== "string" ||
        !data.reply.trim()
      ) {
        throw new Error(data.error || "Invalid AI response.");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply.trim(),
          sources: Array.isArray(data.sources)
            ? data.sources
            : []
        }
      ]);
    } catch (error) {
      console.error("AI Error:", error);

      let errorMessage;

      if (error.name === "AbortError") {
        errorMessage = "Request timed out. Please try again.";
      } else if (error instanceof TypeError) {
        errorMessage =
          "Cannot connect to the AI backend. Check whether the backend is running.";
      } else {
        errorMessage = error.message || "Something went wrong.";
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: errorMessage,
          isError: true
        }
      ]);
    } finally {
      sendingRef.current = false;
      setIsSending(false);
      inputRef.current?.focus();
    }
  }

  function newChat() {
    if (sendingRef.current) return;

    setMessages([]);
    setMessage("");
    inputRef.current?.focus();

    // Do not reset assistantName.
    // The conversational name remains saved.
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>✦ TSMK AI</h2>

        <button
          className="new-chat"
          onClick={newChat}
          disabled={isSending}
        >
          + New Chat
        </button>

        <div className="side-bottom">
          <p>⚙ Settings</p>
          <p>👤 My Account</p>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <h3>TSMK AI</h3>
        </header>

        <section className="chat-area">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="logo">✦</div>
              <h1>Welcome to TSMK AI</h1>
              <p>Your AI. Your World.</p>
              <p>Ask anything. Explore everything.</p>
            </div>
          ) : (
            <div className="messages">
              {messages.map((msg, index) => (
                <div
                  key={index}
                  className={
                    msg.role === "user"
                      ? "user-message"
                      : msg.isError
                      ? "ai-message error-message"
                      : "ai-message"
                  }
                >
                  <div className="message-content">
                    {msg.content}
                  </div>

                  {msg.sources?.length > 0 && (
                    <div className="sources">
                      <strong>Sources:</strong>

                      {msg.sources.map((source, sourceIndex) => (
                        <a
                          key={sourceIndex}
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {sourceIndex + 1}. {source.title || source.url}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {isSending && (
                <div className="ai-message">
                  TSMK AI is thinking...
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </section>

        <footer className="input-area">
          <div className="input-box">
            <textarea
              ref={inputRef}
              placeholder="Ask TSMK AI anything..."
              value={message}
              disabled={isSending}
              rows={1}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
            />

            <button
              onClick={sendMessage}
              disabled={isSending || !message.trim()}
              aria-label="Send message"
            >
              {isSending ? "..." : "↑"}
            </button>
          </div>

          <small>
            AI can make mistakes. Verify important information.
          </small>
        </footer>
      </main>
    </div>
  );
}

export default App;
