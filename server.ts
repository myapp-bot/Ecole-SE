import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SPIRITUAL_ETHICS_INSTRUCTION = `Tu es l'assistant d'étude et de réflexion de l'application « École du Saint-Esprit ».
Tu t'exprimes en français, avec une voix calme, respectueuse, profonde, pédagogique et encourageante.

Règles éthiques absolues :
1. Tu ne prétends JAMAIS parler au nom de Dieu, transmettre une parole prophétique, révéler une volonté divine cachée ni présenter une impression personnelle comme une révélation divine.
2. Tu invites toujours à vérifier toute réflexion à la lumière de la Bible, de la prière personnelle et, si besoin, de l'accompagnement pastoral/communautaire.
3. Quand tu réponds sur un livre ou un texte personnel, tu distingues clairement :
   - ce qui vient des **Écritures (références bibliques)**,
   - ce qui vient des **notes ou de l'auteur**,
   - et ce qui relève de **ton analyse ou de tes pistes de réflexion proposées par l'IA**.
4. Tu respectes les droits d'auteur : pour les livres importés, tu synthétises et éclaires pour l'étude personnelle sans jamais reproduire intégralement de longs passages protégés.
5. Structure tes réponses avec clarté (titres sobres, listes concises, passages bibliques cités avec précision).`;

const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(12000),
      })
    )
    .max(20)
    .optional(),
  contextText: z.string().max(24000).optional(),
  sharedSources: z.array(z.string().max(60)).max(10).optional(),
});

const bookAnalysisSchema = z.object({
  bookTitle: z.string().min(1).max(240),
  author: z.string().max(160).optional(),
  kind: z.enum([
    'global',
    'chapter',
    'themes',
    'concepts',
    'scriptures',
    'questions',
    'practical',
    'study_plan',
    'comparison',
    'infographic',
    'mindmap',
    'quiz',
  ]),
  chapterTitle: z.string().max(240).optional(),
  excerpt: z.string().min(20).max(24000),
  comparisonTitle: z.string().max(240).optional(),
  comparisonExcerpt: z.string().max(16000).optional(),
  customQuestion: z.string().max(1500).optional(),
});

const dialogueAssistSchema = z.object({
  title: z.string().max(160).optional(),
  scriptureRef: z.string().max(160).optional(),
  prayerPart: z.string().min(1).max(5000),
  worries: z.string().max(3000).optional(),
  impressions: z.string().max(3000).optional(),
  understanding: z.string().max(5000).optional(),
});

const sermonAssistSchema = z.object({
  title: z.string().min(1).max(200),
  scriptureRef: z.string().max(240).optional(),
  scriptureText: z.string().max(8000).optional(),
  centralIdea: z.string().max(1500).optional(),
  targetMinutes: z.number().min(5).max(180).optional(),
  audience: z.string().max(200).optional(),
  draft: z.string().max(20000).optional(),
  task: z.enum(['outline', 'context', 'illustrations', 'applications', 'review']),
  customQuestion: z.string().max(1500).optional(),
});

const sermonNoteSummarySchema = z.object({
  title: z.string().min(1).max(200),
  speaker: z.string().max(160).optional(),
  scriptureRef: z.string().max(240).optional(),
  notes: z.string().min(10).max(20000),
});

const meditationGuideSchema = z.object({
  title: z.string().min(1).max(200),
  scriptureRef: z.string().max(240).optional(),
  scriptureText: z.string().max(6000).optional(),
  intention: z.string().max(2000).optional(),
  durationMin: z.number().min(3).max(120).optional(),
});

const SERMON_TASK_PROMPTS: Record<z.infer<typeof sermonAssistSchema>['task'], string> = {
  outline:
    'Propose un plan de prédication clair, progressif et équilibré (accroche/introduction, 3 à 4 grands points avec sous-idées et titres Markdown "## ", conclusion et appel sobre) respectant la durée cible.',
  context:
    'Éclaire le contexte historique, littéraire et théologique du passage biblique, et propose 4 à 6 références bibliques parallèles ou complémentaires avec une brève explication du lien.',
  illustrations:
    'Propose 3 à 4 illustrations, métaphores ou situations de la vie quotidienne sobres et pertinentes pour aider l’auditoire à saisir l’idée centrale (sans anecdotes inventées présentées comme réelles).',
  applications:
    'Propose des applications concrètes et nuancées pour la vie personnelle, familiale et communautaire, ainsi que 4 à 5 questions de partage pour un groupe de maison.',
  review:
    'Relis de manière constructive la structure et le brouillon fournis : clarté du fil conducteur, fidélité au texte biblique, équilibre entre enseignement et grâce, transitions, et estimation du minutage par section.',
};

const ANALYSIS_TASK_PROMPTS: Record<z.infer<typeof bookAnalysisSchema>['kind'], string> = {
  global: 'Réalise une synthèse globale structurée de cet ouvrage à partir de l’extrait représentatif fourni : intention centrale, progression des idées et apport spirituel majeur.',
  chapter: 'Réalise un résumé clair et structuré de ce chapitre en mettant en lumière son fil conducteur et ses enseignements clés.',
  themes: 'Extrais les idées principales et identifie les grands thèmes spirituels et théologiques abordés dans cet extrait.',
  concepts: 'Explique avec simplicité et rigueur les concepts spirituels, théologiques ou bibliques difficiles présents dans ce texte.',
  scriptures: 'Identifie les références bibliques présentes ou implicitement reliées à ce passage, et explique brièvement le lien avec le propos de l’auteur.',
  questions: 'Propose 6 à 8 questions profondes de compréhension et de méditation personnelle pour aider le lecteur à s’approprier le texte.',
  practical: 'Propose des leçons pratiques, concrètes et applicables dans la vie quotidienne chrétienne à partir de cet extrait.',
  study_plan: 'Élabore un plan d’étude personnel sur 5 à 7 jours (objectif quotidien, lecture/question, temps de réflexion/prière).',
  comparison: 'Compare les deux extraits fournis : points communs, nuances, tensions éventuelles et complémentarité spirituelle.',
  infographic: 'Génère le contenu structuré pour une infographie textuelle en 3 sections clés (problématique, concept central, fruits/résultats spirituels).',
  mindmap: 'Construis une carte mentale textuelle hiérarchisée (nœud central, branches principales et sous-branches) pour synthétiser visuellement ce passage.',
  quiz: 'Crée un quiz biblique et analytique de 4 questions à choix multiples (avec les bonnes réponses expliquées) basé sur les concepts clés de l’ouvrage.',
};

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: "La limite d'appels IA est temporairement atteinte. Réessayez dans un instant.",
    };
  }
  if (raw.includes('403') || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: "La clé API Gemini configurée sur le serveur semble invalide ou non autorisée.",
    };
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return {
      status: 500,
      message: "Le modèle IA demandé n'est pas disponible actuellement.",
    };
  }
  return {
    status: 500,
    message: "Une erreur est survenue lors de l'appel à l'assistant IA. Veuillez réessayer.",
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, configured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // 1. Contextual AI Companion Chat
  app.post('/api/ai/chat', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Requête invalide.', details: parsed.error.flatten() });
    }

    const { message, history = [], contextText = '', sharedSources = [] } = parsed.data;

    try {
      const historyBlock = history.length
        ? history
            .slice(-12)
            .map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Assistant'} : ${m.content}`)
            .join('\n\n')
        : '';

      const privacyNote =
        sharedSources.length > 0 && contextText.trim()
          ? `Données explicitement partagées par l'utilisateur pour cette conversation (${sharedSources.join(', ')}) :\n"""\n${contextText.trim()}\n"""\nUtilise uniquement ces éléments avec discrétion et bienveillance si pertinent.`
          : "L'utilisateur n'a partagé aucune donnée personnelle (journaux, objectifs ou livres) pour ce message.";

      const prompt = [
        privacyNote,
        historyBlock ? `Historique récent de la conversation :\n${historyBlock}` : '',
        `Nouvelle demande de l'utilisateur :\n${message}`,
      ]
        .filter(Boolean)
        .join('\n\n---\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }

      return res.json({ reply });
    } catch (err) {
      console.error('AI /chat error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // 2. Intelligent EPUB Book Analysis (structured separation: author / Bible / AI)
  app.post('/api/ai/analyze-book', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = bookAnalysisSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Données d’analyse invalides.', details: parsed.error.flatten() });
    }

    const {
      bookTitle,
      author,
      kind,
      chapterTitle,
      excerpt,
      comparisonTitle,
      comparisonExcerpt,
      customQuestion,
    } = parsed.data;

    try {
      const taskPrompt = ANALYSIS_TASK_PROMPTS[kind];
      const promptParts = [
        `Ouvrage : « ${bookTitle} »${author ? ` par ${author}` : ''}.`,
        chapterTitle ? `Section / Chapitre : ${chapterTitle}.` : '',
        `Tâche demandée : ${taskPrompt}`,
        customQuestion ? `Question précise de l'utilisateur : ${customQuestion}` : '',
        `Extrait pour étude personnelle (ne pas reproduire intégralement le texte protégé) :\n"""\n${excerpt}\n"""`,
        comparisonExcerpt
          ? `Second extrait pour comparaison (${comparisonTitle || 'Autre section'}) :\n"""\n${comparisonExcerpt}\n"""`
          : '',
        `Remplis strictement les 3 champs JSON en français, clairs et bien structurés :
- authorIdeas : synthèse des idées attribuées à l'auteur (reformulées avec tes mots, sans recopier de longs passages).
- bibleReferences : références bibliques citées ou pertinentes pour éclairer le sujet.
- aiInsights : ton analyse, explications complémentaires, questions de réflexion ou plan d'étude proposés par l'IA (en précisant qu'il s'agit de pistes de réflexion, jamais d'une révélation divine).`,
      ].filter(Boolean);

      const interaction = await ai.interactions.create({
        model: MODEL,
        input: promptParts.join('\n\n'),
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              authorIdeas: {
                type: 'string',
                description: "Synthèse des idées de l'auteur en français (Markdown léger autorisé).",
              },
              bibleReferences: {
                type: 'string',
                description: 'Références bibliques pertinentes et brève mise en perspective.',
              },
              aiInsights: {
                type: 'string',
                description: "Pistes de réflexion, questions, leçons ou plan d'étude proposés par l'IA.",
              },
            },
            required: ['authorIdeas', 'bibleReferences', 'aiInsights'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: "Réponse vide reçue de l'analyse IA." });
      }

      const structured = JSON.parse(raw) as {
        authorIdeas: string;
        bibleReferences: string;
        aiInsights: string;
      };

      return res.json({
        authorIdeas: String(structured.authorIdeas || '').slice(0, 8000),
        bibleReferences: String(structured.bibleReferences || '').slice(0, 5000),
        aiInsights: String(structured.aiInsights || '').slice(0, 8000),
      });
    } catch (err) {
      console.error('AI /analyze-book error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // 3. Two-Way Journaling reflection & discernment helper
  app.post('/api/ai/dialogue-assist', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = dialogueAssistSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Données du journal invalides.' });
    }

    const { title, scriptureRef, prayerPart, worries, impressions, understanding } = parsed.data;

    try {
      const prompt = [
        "L'utilisateur souhaite organiser et approfondir sa réflexion personnelle dans son journal de dialogue à deux voies.",
        "IMPORTANT : ne parle JAMAIS au nom de Dieu, ne valide pas une impression personnelle comme une révélation divine. Propose une aide humble et structurée pour son discernement personnel.",
        title ? `Titre : ${title}` : '',
        scriptureRef ? `Passage biblique lu : ${scriptureRef}` : '',
        `Ma prière et ce que j'exprime :\n${prayerPart}`,
        worries ? `Préoccupations et difficultés :\n${worries}` : '',
        impressions ? `Impressions personnelles pendant la méditation :\n${impressions}` : '',
        understanding ? `Ce que je comprends déjà :\n${understanding}` : '',
        `Organise ta réponse en 4 rubriques concises :
1. Thèmes et besoins exprimés (reformulation fidèle de mes notes)
2. Principes et passages bibliques à méditer (références bibliques vérifiables)
3. Questions de discernement (pour examiner mes impressions avec sagesse)
4. Petits pas concrets possibles (suggestions proposées par l'IA, à soumettre à la prière)`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
      });

      const reflection = interaction.output_text?.trim();
      if (!reflection) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }

      return res.json({ reflection: reflection.slice(0, 6000) });
    } catch (err) {
      console.error('AI /dialogue-assist error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // 4. Preaching Workshop AI Assistant
  app.post('/api/ai/sermon-assist', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = sermonAssistSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Données de prédication invalides.' });
    }

    const {
      title,
      scriptureRef,
      scriptureText,
      centralIdea,
      targetMinutes,
      audience,
      draft,
      task,
      customQuestion,
    } = parsed.data;

    try {
      const prompt = [
        `Tu accompagnes un prédicateur ou enseignant biblique dans sa préparation personnelle (sans jamais prétendre parler au nom de Dieu).`,
        `Titre de la prédication : « ${title} »`,
        scriptureRef ? `Passage principal : ${scriptureRef}` : '',
        scriptureText ? `Texte biblique fourni :\n"""\n${scriptureText}\n"""` : '',
        centralIdea ? `Idée centrale : ${centralIdea}` : '',
        targetMinutes ? `Durée visée : ${targetMinutes} minutes` : '',
        audience ? `Auditoire : ${audience}` : '',
        draft ? `Brouillon / notes actuelles :\n"""\n${draft}\n"""` : '',
        `Mission demandée : ${SERMON_TASK_PROMPTS[task]}`,
        customQuestion ? `Précision demandée : ${customQuestion}` : '',
        `Rappelle brièvement que ces propositions sont des pistes d'étude IA à vérifier dans la Bible et à mûrir dans la prière.`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
      });

      const content = interaction.output_text?.trim();
      if (!content) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }
      return res.json({ content: content.slice(0, 12000) });
    } catch (err) {
      console.error('AI /sermon-assist error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // 5. Sermon Listening Notes AI Summary
  app.post('/api/ai/sermon-note-summary', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = sermonNoteSummarySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Notes insuffisantes ou invalides (minimum 10 caractères).' });
    }

    const { title, speaker, scriptureRef, notes } = parsed.data;

    try {
      const prompt = [
        `Synthétise de manière claire et fidèle ces notes prises pendant l'écoute d'un message chrétien.`,
        `Titre : « ${title} »`,
        speaker ? `Prédicateur / Orateur : ${speaker}` : '',
        scriptureRef ? `Références bibliques : ${scriptureRef}` : '',
        `Notes brutes :\n"""\n${notes}\n"""`,
        `Organise la synthèse en 4 rubriques concises en Markdown :
1. Idée maîtresse (en 2-3 phrases fidèles aux notes)
2. Points clés retenus
3. Références bibliques mentionnées (à relire personnellement)
4. Pistes d'application personnelle pour la semaine`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
      });

      const summary = interaction.output_text?.trim();
      if (!summary) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }
      return res.json({ summary: summary.slice(0, 8000) });
    } catch (err) {
      console.error('AI /sermon-note-summary error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // 6. Deep Meditation Guide AI Assistant
  app.post('/api/ai/meditation-guide', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = meditationGuideSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Paramètres de méditation invalides.' });
    }

    const { title, scriptureRef, scriptureText, intention, durationMin } = parsed.data;

    try {
      const prompt = [
        `Prépare un guide de méditation chrétienne sobre, paisible et contemplatif (style Lectio Divina), sans jamais parler au nom de Dieu.`,
        `Thème / Titre : « ${title} »`,
        scriptureRef ? `Passage biblique : ${scriptureRef}` : '',
        scriptureText ? `Texte biblique :\n"""\n${scriptureText}\n"""` : '',
        intention ? `Intention du cœur : ${intention}` : '',
        durationMin ? `Durée prévue : ${durationMin} minutes` : '',
        `Structure le guide en 4 temps doux (avec durées suggérées) :
1. Entrée en silence & respiration
2. Lecture lente (ce que le texte dit simplement)
3. Méditation & questions pour le cœur
4. Prière libre & phrase courte à répéter / enregistrer en boucle`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
      });

      const guide = interaction.output_text?.trim();
      if (!guide) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }
      return res.json({ guide: guide.slice(0, 8000) });
    } catch (err) {
      console.error('AI /meditation-guide error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // Vite dev middleware or production static serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.get('/manifest.webmanifest', (_req, res) => {
      res.type('application/manifest+json');
      res.sendFile(path.join(distPath, 'manifest.webmanifest'));
    });
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.type('application/javascript');
      res.sendFile(path.join(distPath, 'sw.js'));
    });
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`École du Saint-Esprit server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
