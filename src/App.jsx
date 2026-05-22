import { useState, useRef, useEffect } from 'react'
import { GoogleGenerativeAI } from '@google/generative-ai'
import ReactMarkdown from 'react-markdown'

function App() {
  // 1. GESTION D'ÉTAT (STATE) : La mémoire de l'application
  // Initialise les sessions depuis le stockage local, ou crée une nouvelle session vide
  const [sessions, setSessions] = useState(() => {
    const saved = localStorage.getItem('geminiSessions')
    return saved ? JSON.parse(saved) : [{ id: Date.now(), title: 'Nouvelle discussion', messages: [] }]
  })
  
  // Mémorise quelle discussion est actuellement affichée à l'écran
  const [activeSessionId, setActiveSessionId] = useState(() => {
    const savedId = localStorage.getItem('geminiActiveSession')
    return savedId ? JSON.parse(savedId) : (sessions[0]?.id || Date.now())
  })

  // Stocke le texte que l'utilisateur est en train de taper
  const [input, setInput] = useState('')
  // Indique si l'IA est en train de réfléchir (pour afficher l'animation de chargement)
  const [isLoading, setIsLoading] = useState(false)
  
  // useRef crée une "ancre" invisible pour forcer le scroll vers le bas
  const messagesEndRef = useRef(null)

  // 2. EFFETS (USEEFFECT) : Actions automatiques
  // Sauvegarde automatiquement l'historique dans le navigateur (localStorage) dès qu'il y a un changement
  useEffect(() => {
    localStorage.setItem('geminiSessions', JSON.stringify(sessions))
    localStorage.setItem('geminiActiveSession', JSON.stringify(activeSessionId))
  }, [sessions, activeSessionId])

  // Détermine les messages de la session active actuelle
  const currentSession = sessions.find(s => s.id === activeSessionId) || sessions[0]
  const messages = currentSession ? currentSession.messages : []

  // Fonction pour scroller tout en bas
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }
  
  // Déclenche le scroll automatique à chaque fois qu'un nouveau message est ajouté
  useEffect(() => {
    scrollToBottom()
  }, [messages])

  // 3. FONCTIONS LOGIQUES
  // Crée un nouveau chat vide et le définit comme actif
  const createNewChat = () => {
    const newSession = { id: Date.now(), title: 'Nouvelle discussion', messages: [] }
    setSessions(prev => [newSession, ...prev])
    setActiveSessionId(newSession.id)
  }

  // La fonction principale qui gère l'envoi du message à l'API Google
  const handleSend = async () => {
    if (!input.trim()) return // Empêche l'envoi de messages vides

    const userMessage = { role: 'user', parts: [{ text: input }] }
    
    // Règle d'immutabilité React : on crée une copie (map) pour mettre à jour l'historique
    // On génère aussi un titre basé sur le premier message
    setSessions(prevSessions => prevSessions.map(session => {
      if (session.id === activeSessionId) {
        const updatedMessages = [...session.messages, userMessage]
        const newTitle = session.messages.length === 0 ? input.substring(0, 20) + '...' : session.title
        return { ...session, messages: updatedMessages, title: newTitle }
      }
      return session
    }))
    
    setInput('') // Vide la barre de texte
    setIsLoading(true) // Active l'animation de chargement

    try {
      // Connexion sécurisée à l'API Gemini en utilisant la clé cachée dans le fichier .env
      const genAI = new GoogleGenerativeAI(import.meta.env.VITE_GEMINI_API_KEY)
      const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash" })

      // Prépare l'historique pour que l'IA se souvienne du contexte de la conversation
      const history = messages.map(msg => ({
        role: msg.role,
        parts: msg.parts,
      }))

      // Envoie le message et attend la réponse (await)
      const chat = model.startChat({ history })
      const result = await chat.sendMessage(input)
      const text = result.response.text()

      const botMessage = { role: 'model', parts: [{ text }] }
      
      // Ajoute la réponse de l'IA à la discussion active
      setSessions(prevSessions => prevSessions.map(session => {
        if (session.id === activeSessionId) {
          return { ...session, messages: [...session.messages, botMessage] }
        }
        return session
      }))

    } catch (error) {
      console.error("Error:", error)
      const errorMessage = { role: 'model', parts: [{ text: "⚠️ Erreur : Vérifiez votre clé API ou votre connexion internet." }] }
      setSessions(prevSessions => prevSessions.map(session => {
        if (session.id === activeSessionId) {
          return { ...session, messages: [...session.messages, errorMessage] }
        }
        return session
      }))
    } finally {
      setIsLoading(false) // Arrête l'animation de chargement peu importe le résultat
    }
  }

  // UX : Permet d'envoyer le message avec la touche "Entrée" (sans Majuscule)
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault() // Bloque le saut de ligne par défaut
      handleSend()
    }
  }

  // 4. INTERFACE UTILISATEUR (JSX & TAILWIND CSS)
  return (
    <div className="flex h-screen bg-gray-100 font-sans">
      
      {/* BARRE LATÉRALE (Sidebar) : Affiche l'historique des discussions */}
      <div className="w-64 bg-gray-900 text-white flex flex-col">
        <div className="p-4">
          <button 
            onClick={createNewChat}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded transition"
          >
            + Nouvelle discussion
          </button>
        </div>
        <div className="flex-1 p-4 overflow-y-auto">
          <h3 className="text-sm text-gray-400 mb-4 font-bold border-b border-gray-700 pb-2">Historique des discussions</h3>
          <div className="space-y-2">
            {sessions.map(session => (
              <button
                key={session.id}
                onClick={() => setActiveSessionId(session.id)}
                className={`w-full text-left p-2 rounded text-sm truncate transition ${activeSessionId === session.id ? 'bg-gray-700' : 'hover:bg-gray-800 text-gray-300'}`}
              >
                💬 {session.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ZONE PRINCIPALE : L'espace de chat */}
      <div className="flex-1 flex flex-col h-full bg-white">
        
        {/* En-tête (Header) */}
        <div className="border-b p-4 flex justify-between items-center bg-gray-50">
          <h1 className="text-xl font-bold text-gray-800">Gemini 3.5 Flash</h1>
          <span className="text-sm bg-green-100 text-green-800 px-2 py-1 rounded">En ligne</span>
        </div>

        {/* Affichage des bulles de messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {messages.length === 0 && (
            <div className="text-center text-gray-400 mt-20">
              Posez-moi une question pour commencer.
            </div>
          )}
          {messages.map((msg, index) => (
            <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[70%] rounded-lg p-4 ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-800 border'}`}>
                <div className="text-xs font-bold mb-1 opacity-75">
                  {msg.role === 'user' ? 'Vous' : 'Gemini'}
                </div>
                <div className="prose prose-sm max-w-none">
                  {/* ReactMarkdown convertit le texte brut de l'IA en HTML propre */}
                  {msg.role === 'model' ? (
                    <ReactMarkdown>{msg.parts[0].text}</ReactMarkdown>
                  ) : (
                    msg.parts[0].text
                  )}
                </div>
              </div>
            </div>
          ))}
          {/* Animation de chargement pendant que l'IA réfléchit */}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-gray-100 border rounded-lg p-4 text-gray-500 animate-pulse">
                Gemini est en train d'écrire...
              </div>
            </div>
          )}
          {/* L'ancre invisible pour le scroll automatique */}
          <div ref={messagesEndRef} />
        </div>

        {/* Barre de saisie (Input Area) */}
        <div className="p-4 bg-white border-t">
          <div className="max-w-4xl mx-auto flex items-end gap-2">
            <textarea
              className="flex-1 border rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              rows="2"
              placeholder="Écrivez votre message ici... (Entrée pour envoyer, Maj+Entrée pour passer à la ligne)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-lg h-[50px] w-[50px] flex items-center justify-center transition disabled:opacity-50"
              onClick={handleSend}
              disabled={isLoading || !input.trim()}
            >
              ➤
            </button>
          </div>
        </div>
        
      </div>
    </div>
  )
}

export default App