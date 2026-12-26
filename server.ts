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
const DEFAULT_MODEL = 'gemini-helium';

function getModel(req: express.Request): string {
  const headerModel = req.headers['x-gemini-model'];
  if (typeof headerModel === 'string' && headerModel.trim()) return headerModel.trim();
  const bodyModel = req.body?.model;
  if (typeof bodyModel === 'string' && bodyModel.trim()) return bodyModel.trim();
  return process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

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

const readingPlanSchema = z.object({
  themeLabel: z.string().min(1).max(120),
  focusDetail: z.string().max(800).optional(),
  durationDays: z.number().int().min(3).max(30),
  pace: z.enum(['gentle', 'balanced', 'deep']),
});

const bibleStudySchema = z.object({
  reference: z.string().min(1).max(160),
  passageText: z.string().max(12000).optional(),
  mode: z.enum(['summary', 'deep']).optional(),
  language: z.enum(['fr', 'mg', 'en']).optional(),
  followUpQuestion: z.string().max(1000).optional(),
  planTheme: z.string().max(160).optional(),
  planFocus: z.string().max(400).optional(),
  reviewAnswers: z
    .array(
      z.object({
        question: z.string().max(500),
        answer: z.string().max(2000),
      })
    )
    .max(5)
    .optional(),
});

const concordanceSchema = z.object({
  query: z.string().min(1).max(200),
  language: z.enum(['fr', 'mg', 'en']).optional(),
  mode: z.enum(['theme', 'verse']).optional(),
  verseReference: z.string().max(160).optional(),
  verseText: z.string().max(2000).optional(),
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
  infographic:
    'Génère une infographie textuelle très aérée et hiérarchisée en Markdown strict (AUCUN pavé de texte compact). Structure obligatoirement en 3 sections distinctes séparées par des lignes vides : `## 1. Problématique`, `## 2. Concept central`, `## 3. Fruits & résultats spirituels`. Sous chaque titre `##`, mets une phrase-choc d’accroche en **gras**, puis 3 à 4 puces courtes (`- **Mot-clé** : explication concise en 1 ligne`). Termine par une section `## À retenir` avec 1 phrase mémorisable.',
  mindmap:
    'Construis une carte mentale textuelle clairement hiérarchisée en Markdown strict (AUCUN paragraphe dense). Utilise un titre `## Nœud central : [Titre]`, puis 4 à 5 branches principales en listes de niveau 1 (`- **Branche**`), et pour chaque branche 2 à 3 sous-branches indentées de 2 espaces (`  - sous-idée concise`). Chaque nœud doit rester court (3 à 10 mots maximum).',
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
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });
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
        model: getModel(req),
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
        model: getModel(req),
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
        model: getModel(req),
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
        model: getModel(req),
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
        model: getModel(req),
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
        model: getModel(req),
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

  // 7. Personalized Bible Reading Plan Generator (4-step wizard)
  app.post('/api/ai/reading-plan', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = readingPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Paramètres du plan invalides.' });
    }

    const { themeLabel, focusDetail = '', durationDays, pace } = parsed.data;
    const paceLabel =
      pace === 'gentle'
        ? 'court (~5 minutes/jour, chapitres brefs ou riches en consolation)'
        : pace === 'deep'
          ? 'approfondi (~25-30 minutes/jour)'
          : 'équilibré (~15 minutes/jour)';

    try {
      const prompt = [
        `Crée un plan de lecture biblique personnalisé de ${durationDays} jours en français.`,
        `Thème principal : ${themeLabel}.`,
        focusDetail.trim() ? `Situation ou besoin précis : ${focusDetail.trim()}.` : '',
        `Rythme souhaité : ${paceLabel}.`,
        `Consignes strictes :
- Chaque jour doit pointer vers UN livre biblique canonique réel en français (ex: Genèse, Psaumes, Proverbes, Ésaïe, Matthieu, Marc, Luc, Jean, Actes, Romains, 1 Corinthiens, Galates, Éphésiens, Philippiens, Colossiens, Hébreux, Jacques, 1 Pierre, 1 Jean) et un numéro de chapitre valide.
- Varie les livres entre Ancien et Nouveau Testament avec une progression spirituelle cohérente (accueil, vérité, ancrage, espérance, mise en pratique).
- Pour chaque jour, rédige un titre court et inspirant et une note de réflexion (1 à 2 phrases sobres et encourageantes, sans jamais parler au nom de Dieu).`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: getModel(req),
        input: prompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Titre court du plan (max 60 caractères).' },
              description: { type: 'string', description: 'Courte description encourageante (1-2 phrases).' },
              days: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    day: { type: 'integer' },
                    title: { type: 'string', description: 'Titre du jour (ex: Paix dans la tempête).' },
                    bookName: { type: 'string', description: 'Nom exact du livre biblique en français.' },
                    chapter: { type: 'integer', description: 'Numéro de chapitre valide.' },
                    note: { type: 'string', description: 'Piste de méditation (1-2 phrases).' },
                  },
                  required: ['day', 'title', 'bookName', 'chapter', 'note'],
                },
              },
            },
            required: ['name', 'description', 'days'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }
      const data = JSON.parse(raw) as {
        name?: string;
        description?: string;
        days?: Array<{ day?: number; title?: string; bookName?: string; chapter?: number; note?: string }>;
      };
      return res.json(data);
    } catch (err) {
      console.error('AI /reading-plan error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // 8. Ethan Bible–style Passage Study (Summary / Deep Study / Who / Where / Themes / Follow-up Q&A)
  app.post('/api/ai/bible-study', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = bibleStudySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Paramètres d’étude biblique invalides.' });
    }

    const {
      reference,
      passageText = '',
      mode = 'summary',
      language = 'fr',
      followUpQuestion = '',
      planTheme = '',
      planFocus = '',
      reviewAnswers,
    } = parsed.data;
    const isEn = language === 'en';
    const isMg = language === 'mg';

    try {
      // Optional gentle reflection-answer verification
      if (reviewAnswers && reviewAnswers.length > 0) {
        const formattedQa = reviewAnswers
          .map((item, idx) => `${idx + 1}. Question : ${item.question}\n   Réponse : ${item.answer || '(vide)'}`)
          .join('\n\n');
        const reviewPrompt = [
          isEn
            ? `A reader completed reflection questions for "${reference}"${planTheme ? ` (plan: ${planTheme})` : ''}. Give warm, concise, honest, scripture-grounded feedback for each answer (1-2 sentences each) and a brief encouraging closing sentence. Never claim to speak for God.`
            : isMg
              ? `Namaly fanontaniana fisaintsainana momba ny "${reference}"${planTheme ? ` (fandaharana: ${planTheme})` : ''} ny mpamaky. Omeo fanehoan-kevitra malemy fanahy, fohy ary miorina amin'ny Soratra Masina isaky ny valiny (fehezanteny 1-2) ary teny fampaherezana fohy. Aza milaza fa miteny amin'ny anaran'Andriamanitra.`
              : `Un lecteur a répondu aux questions de réflexion sur « ${reference} »${planTheme ? ` (parcours : ${planTheme})` : ''}. Donne un retour bienveillant, sobre, précis et fidèle au texte biblique pour chaque réponse (1 à 2 phrases par réponse) puis un court mot d'encouragement final. Ne prétends jamais parler au nom de Dieu.`,
          passageText.trim() ? `Texte de référence :\n"""\n${passageText.trim().slice(0, 5000)}\n"""` : '',
          formattedQa,
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await ai.interactions.create({
          model: getModel(req),
          input: reviewPrompt,
          system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                feedbacks: { type: 'array', items: { type: 'string' } },
                encouragement: { type: 'string' },
              },
              required: ['feedbacks', 'encouragement'],
            },
          },
        });
        const raw = interaction.output_text?.trim();
        if (!raw) {
          return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
        }
        const data = JSON.parse(raw);
        return res.json({
          feedbacks: Array.isArray(data.feedbacks)
            ? data.feedbacks.slice(0, 5).map((s: unknown) => String(s).slice(0, 600))
            : [],
          encouragement: String(data.encouragement || '').slice(0, 800),
        });
      }

      if (followUpQuestion.trim()) {
        const qaPrompt = [
          isEn
            ? `The user is studying the Bible passage "${reference}" and asks a follow-up question. Reply warmly, faithfully to Scripture, clearly, concisely (3–6 sentences or short bullet points), in English.`
            : isMg
              ? `Mandalina ny andalan-teny "${reference}" ao amin'ny Baiboly ny mpampiasa ary mametraka fanontaniana. Valio amin'ny fiteny Malagasy mazava, mafana ary mahatoky amin'ny Soratra Masina (fehezanteny 3 hatramin'ny 6 na teboka fohy). Aza milaza mihitsy fa miteny amin'ny anaran'Andriamanitra.`
              : `L'utilisateur étudie le passage biblique « ${reference} » et pose une question de suivi. Réponds avec clarté, chaleur et fidélité aux Écritures en français (3 à 6 phrases ou puces courtes), sans jamais prétendre parler au nom de Dieu.`,
          passageText.trim() ? `Texte de référence :\n"""\n${passageText.trim().slice(0, 6000)}\n"""` : '',
          `Question : ${followUpQuestion.trim()}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await ai.interactions.create({
          model: getModel(req),
          input: qaPrompt,
          system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
          store: false,
        });
        const answer = interaction.output_text?.trim();
        if (!answer) {
          return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
        }
        return res.json({ answer: answer.slice(0, 4000) });
      }

      const planCtx =
        planTheme || planFocus
          ? isEn
            ? `Reading plan context: "${planTheme}"${planFocus ? ` — ${planFocus}` : ''}. Personalize "personalWord" and the 3rd reflection question toward this life context.`
            : isMg
              ? `Tontolon'ny fandaharana famakiana: "${planTheme}"${planFocus ? ` — ${planFocus}` : ''}. Ampifandraiso amin'izany ny "personalWord" sy ny fanontaniana faha-3.`
              : `Contexte du parcours de lecture : « ${planTheme} »${planFocus ? ` — ${planFocus}` : ''}. Personnalise le champ "personalWord" et la 3e question de réflexion en lien discret avec ce thème.`
          : '';

      const studyPrompt = [
        isEn
          ? `Prepare a rich, warm, crystal-clear structured Bible study guide for "${reference}" in English (mode requested: ${mode}).`
          : isMg
            ? `Omano amin'ny fiteny Malagasy mazava, mafana ary mahatoky amin'ny Baiboly ny fandalinana voarafitra ho an'ny "${reference}" (karazana: ${mode}).`
            : `Prépare un parcours complet d'étude biblique riche, chaleureux, limpide et fidèle aux Écritures pour « ${reference} » en français (mode demandé : ${mode}).`,
        planCtx,
        passageText.trim() ? `Texte biblique fourni :\n"""\n${passageText.trim().slice(0, 8000)}\n"""` : '',
        isEn
          ? `Fill every JSON field thoroughly in English (except bookName in relatedPassages, which must use exact French canonical book names like Genèse, 2 Samuel, Psaumes, Romains, Hébreux, Matthieu, Jean so our Bible reader opens them directly):
- summary: 1 crisp narrative paragraph
- deepStudy: 1 rich theological overview paragraph explaining the arc, historical background, and significance
- whatYouMightMiss: 4-5 surprising historical, linguistic, or literary insights ({ title, explanation })
- teachings: 4-5 core biblical teachings ({ title, explanation })
- characters: key figures ({ name, role, description })
- timeline: chronological/structural progression with verse ranges ({ label, description })
- places: important places and their meaning ({ name, description })
- relatedPassages: 4 canonical cross-references ({ reference, bookName, chapter, verse, note })
- liveIt: 4 concrete daily application bullet points
- prayerFocus: 1 short sincere prayer (1-2 sentences)
- personalWord: 1 warm short encouragement tailored to the reader (never claiming to speak as God)
- reflectionQuestions: exactly 3 questions ({ question, hint }): questions 1 & 2 check comprehension of specific verses, question 3 invites honest personal reflection
- who, where, themes, keyVerses, application, prayer: concise legacy equivalents.`
          : isMg
            ? `Fenoy amin'ny teny Malagasy mazava ny saha JSON rehetra (afa-tsy bookName ao amin'ny relatedPassages izay tokony hampiasa anarana boky frantsay marina toy ny Genèse, 2 Samuel, Psaumes, Romains, Hébreux, Matthieu, Jean mba hisokatra mivantana ao amin'ny Baiboly):
- summary: famintinana 1 andinin-tsoratra
- deepStudy: fanazavana teolojika lalina 1 andinin-tsoratra
- whatYouMightMiss: hevitra lalina 4-5 mety ho tsy voamarika ({ title, explanation })
- teachings: fampianarana lehibe 4-5 ({ title, explanation })
- characters: olona voatonona ({ name, role, description })
- timeline: filaharan-javatra sy andininy ({ label, description })
- places: toerana manan-danja ({ name, description })
- relatedPassages: andininy mifandraika 4 ({ reference, bookName, chapter, verse, note })
- liveIt: fampiharana azo atao 4
- prayerFocus: vavaka fohy 1-2 fehezanteny
- personalWord: teny fampaherezana mafana (aza milaza fa miteny amin'ny anaran'Andriamanitra)
- reflectionQuestions: fanontaniana 3 ({ question, hint }): 2 momba ny andininy mazava, 1 momba ny fiainana manokana
- who, where, themes, keyVerses, application, prayer.`
            : `Remplis avec profondeur et clarté chaque champ JSON en français (ne prétends JAMAIS parler au nom de Dieu dans personalWord ou prayerFocus) :
- summary : 1 paragraphe narratif limpide
- deepStudy : 1 paragraphe riche d'étude approfondie (contexte historique, progression du texte, portée théologique et importance du passage)
- whatYouMightMiss : 4 à 5 éclairages profonds ou subtils que le lecteur risque de manquer ({ title, explanation }) — détails historiques, hébreux/grecs, échos bibliques
- teachings : 4 à 5 enseignements majeurs du chapitre ({ title, explanation })
- characters : personnages clés ({ name, role, description })
- timeline : déroulé / chronologie des versets ou événements ({ label, description })
- places : lieux mentionnés et leur portée symbolique/historique ({ name, description })
- relatedPassages : 4 passages bibliques liés ({ reference, bookName, chapter, verse, note }) avec bookName = nom canonique français exact (ex: 2 Samuel, Psaumes, Romains, Hébreux, Matthieu, Jean)
- liveIt : 4 applications concrètes et directes pour vivre ce chapitre aujourd'hui
- prayerFocus : 1 courte prière personnelle et sincère (1-2 phrases)
- personalWord : 1 court mot d'encouragement chaleureux (« Une parole pour vous », 3-4 phrases sobres et bienveillantes, jamais présenté comme une prophétie divine)
- reflectionQuestions : exactement 3 questions ({ question, hint }) : 2 questions de compréhension précises rattachées à des numéros de versets + 1 question personnelle honnête liée au thème du parcours
- who, where, themes, keyVerses, application, prayer : équivalents concis.`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: getModel(req),
        input: studyPrompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              deepStudy: { type: 'string' },
              whatYouMightMiss: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { title: { type: 'string' }, explanation: { type: 'string' } },
                  required: ['title', 'explanation'],
                },
              },
              teachings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { title: { type: 'string' }, explanation: { type: 'string' } },
                  required: ['title', 'explanation'],
                },
              },
              characters: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    role: { type: 'string' },
                    description: { type: 'string' },
                  },
                  required: ['name', 'role', 'description'],
                },
              },
              timeline: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { label: { type: 'string' }, description: { type: 'string' } },
                  required: ['label', 'description'],
                },
              },
              places: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { name: { type: 'string' }, description: { type: 'string' } },
                  required: ['name', 'description'],
                },
              },
              relatedPassages: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    reference: { type: 'string' },
                    bookName: { type: 'string' },
                    chapter: { type: 'integer' },
                    verse: { type: 'integer' },
                    note: { type: 'string' },
                  },
                  required: ['reference', 'bookName', 'chapter', 'verse', 'note'],
                },
              },
              liveIt: { type: 'array', items: { type: 'string' } },
              prayerFocus: { type: 'string' },
              personalWord: { type: 'string' },
              reflectionQuestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { question: { type: 'string' }, hint: { type: 'string' } },
                  required: ['question'],
                },
              },
              who: { type: 'array', items: { type: 'string' } },
              where: { type: 'array', items: { type: 'string' } },
              themes: { type: 'array', items: { type: 'string' } },
              keyVerses: { type: 'array', items: { type: 'string' } },
              application: { type: 'string' },
              prayer: { type: 'string' },
            },
            required: [
              'summary',
              'deepStudy',
              'whatYouMightMiss',
              'teachings',
              'characters',
              'timeline',
              'places',
              'relatedPassages',
              'liveIt',
              'prayerFocus',
              'personalWord',
              'reflectionQuestions',
              'who',
              'where',
              'themes',
              'keyVerses',
              'application',
              'prayer',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }
      const data = JSON.parse(raw);
      const mapTitleExpl = (arr: unknown, max: number) =>
        Array.isArray(arr)
          ? arr
              .slice(0, max)
              .map((item: Record<string, unknown>) => ({
                title: String(item?.title || '').slice(0, 140),
                explanation: String(item?.explanation || '').slice(0, 800),
              }))
              .filter((x) => x.title && x.explanation)
          : [];

      return res.json({
        summary: String(data.summary || '').slice(0, 3000),
        deepStudy: String(data.deepStudy || '').slice(0, 7000),
        whatYouMightMiss: mapTitleExpl(data.whatYouMightMiss, 6),
        teachings: mapTitleExpl(data.teachings, 6),
        characters: Array.isArray(data.characters)
          ? data.characters
              .slice(0, 10)
              .map((c: Record<string, unknown>) => ({
                name: String(c?.name || '').slice(0, 80),
                role: String(c?.role || '').slice(0, 80),
                description: String(c?.description || '').slice(0, 600),
              }))
              .filter((c: { name: string }) => c.name)
          : [],
        timeline: Array.isArray(data.timeline)
          ? data.timeline
              .slice(0, 10)
              .map((tItem: Record<string, unknown>) => ({
                label: String(tItem?.label || '').slice(0, 120),
                description: String(tItem?.description || '').slice(0, 600),
              }))
              .filter((tItem: { label: string }) => tItem.label)
          : [],
        places: Array.isArray(data.places)
          ? data.places
              .slice(0, 8)
              .map((p: Record<string, unknown>) => ({
                name: String(p?.name || '').slice(0, 100),
                description: String(p?.description || '').slice(0, 600),
              }))
              .filter((p: { name: string }) => p.name)
          : [],
        relatedPassages: Array.isArray(data.relatedPassages)
          ? data.relatedPassages
              .slice(0, 8)
              .map((r: Record<string, unknown>) => ({
                reference: String(r?.reference || '').slice(0, 100),
                bookName: String(r?.bookName || '').slice(0, 60),
                chapter: Math.max(1, Math.round(Number(r?.chapter) || 1)),
                verse: Math.max(1, Math.round(Number(r?.verse) || 1)),
                note: String(r?.note || '').slice(0, 500),
              }))
              .filter((r: { reference: string }) => r.reference)
          : [],
        liveIt: Array.isArray(data.liveIt)
          ? data.liveIt.slice(0, 6).map((s: unknown) => String(s).slice(0, 400)).filter(Boolean)
          : [],
        prayerFocus: String(data.prayerFocus || data.prayer || '').slice(0, 1000),
        personalWord: String(data.personalWord || '').slice(0, 1600),
        reflectionQuestions: Array.isArray(data.reflectionQuestions)
          ? data.reflectionQuestions
              .slice(0, 5)
              .map((q: Record<string, unknown>) => ({
                question: String(q?.question || '').slice(0, 500),
                hint: String(q?.hint || '').slice(0, 200),
              }))
              .filter((q: { question: string }) => q.question)
          : [],
        who: Array.isArray(data.who) ? data.who.slice(0, 12).map((s: unknown) => String(s).slice(0, 60)) : [],
        where: Array.isArray(data.where) ? data.where.slice(0, 10).map((s: unknown) => String(s).slice(0, 60)) : [],
        themes: Array.isArray(data.themes) ? data.themes.slice(0, 8).map((s: unknown) => String(s).slice(0, 60)) : [],
        keyVerses: Array.isArray(data.keyVerses) ? data.keyVerses.slice(0, 8).map((s: unknown) => String(s).slice(0, 80)) : [],
        application: String(data.application || '').slice(0, 2000),
        prayer: String(data.prayer || '').slice(0, 1500),
      });
    } catch (err) {
      console.error('AI /bible-study error:', err);
      const { status, message: msg } = formatApiError(err);
      return res.status(status).json({ error: msg });
    }
  });

  // 9. AI Bible Concordance (semantic, thematic & verse-linked cross-references)
  app.post('/api/ai/concordance', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "La clé Gemini n'est pas configurée côté serveur (GEMINI_API_KEY).",
      });
    }

    const parsed = concordanceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Requête de concordance invalide.' });
    }

    const { query, language = 'fr', mode = 'theme', verseReference = '', verseText = '' } = parsed.data;
    const isEn = language === 'en';
    const isMg = language === 'mg';
    const isVerseMode = mode === 'verse' || Boolean(verseReference.trim());

    try {
      const prompt = isVerseMode
        ? isEn
          ? `Find 8 to 10 verified canonical Bible cross-references (parallel passages, Old Testament roots, New Testament echoes, fulfillments) directly linked to ${verseReference || query}.${verseText ? `\nVerse text: """${verseText.slice(0, 1200)}"""` : ''}\nProvide a concise synthesis of the verse's central thread, an optional Strong's hint, and exact French canonical book names in bookName (e.g., Genèse, Psaumes, Proverbes, Ésaïe, Matthieu, Jean, Romains, Philippiens, Hébreux, Jacques).`
          : isMg
            ? `Mitadiava andinin-tsoratra 8 hatramin'ny 10 mifandraika mivantana (parallel passages, fototra Testamenta Taloha, fanehoana Testamenta Vaovao) amin'ny ${verseReference || query}.${verseText ? `\nAndininy: """${verseText.slice(0, 1200)}"""` : ''}\nAmpiasao ny anarana boky frantsay marina ao amin'ny saha bookName (toy ny Genèse, Psaumes, Romains, Hébreux, Matthieu, Jean).`
            : `Trouve 8 à 10 passages bibliques directement liés (parallèles, citations/échos entre Ancien et Nouveau Testament, accomplissements, contrastes éclairants) au verset : « ${verseReference || query} ».${verseText ? `\nTexte du verset : """${verseText.slice(0, 1200)}"""` : ''}\nIndique le fil théologique central dans definition, un indice Strong’s éventuel dans strongHint, et utilise strictement les noms canoniques français exacts dans bookName (ex: Genèse, 2 Samuel, Psaumes, Proverbes, Ésaïe, Matthieu, Jean, Romains, Éphésiens, Philippiens, Hébreux, Jacques).`
        : isEn
          ? `Build a concise biblical concordance for the topic, word, or question: "${query}". Provide a crisp theological definition, an optional Strong's hint (Greek/Hebrew term if helpful), and 8 to 10 verified canonical Bible references spread across Old and New Testaments with exact French canonical book names (e.g., Genèse, Psaumes, Proverbes, Ésaïe, Matthieu, Jean, Romains, Philippiens, Hébreux, Jacques).`
          : isMg
            ? `Manaova concordance (lisitr'andininy) ara-baiboly mazava ho an'ny lohahevitra na teny: "${query}" amin'ny teny Malagasy. Omeo famaritana fohy, torohevitra Strong's raha ilaina, ary andinin-tsoratra 8 hatramin'ny 10 (ampiasao ny anarana boky frantsay marina ao amin'ny saha bookName toy ny Genèse, Psaumes, Proverbes, Ésaïe, Matthieu, Jean, Romains, Philippiens, Hébreux, Jacques mba hahafahan'ny fampiharana manokatra azy).`
            : `Construis une concordance biblique rigoureuse pour le thème, mot ou besoin : « ${query} ». Fournis une brève définition biblique, un indice Strong’s éventuel (mot hébreu/grec si pertinent), et 8 à 10 références bibliques canoniques réelles réparties entre l’Ancien et le Nouveau Testament avec le nom exact du livre en français (ex: Genèse, Psaumes, Proverbes, Ésaïe, Matthieu, Jean, Romains, Éphésiens, Philippiens, Hébreux, Jacques). Pour chaque entrée, donne un court extrait fidèle ou résumé du verset et pourquoi il éclaire la recherche.`;

      const interaction = await ai.interactions.create({
        model: getModel(req),
        input: prompt,
        system_instruction: SPIRITUAL_ETHICS_INSTRUCTION,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              theme: { type: 'string' },
              definition: { type: 'string' },
              strongHint: { type: 'string' },
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    reference: { type: 'string' },
                    bookName: { type: 'string' },
                    chapter: { type: 'integer' },
                    verse: { type: 'integer' },
                    excerpt: { type: 'string' },
                    relevance: { type: 'string' },
                  },
                  required: ['reference', 'bookName', 'chapter', 'verse', 'excerpt', 'relevance'],
                },
              },
            },
            required: ['theme', 'definition', 'entries'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: "Réponse vide reçue de l'assistant IA." });
      }
      const data = JSON.parse(raw);
      return res.json({
        theme: String(data.theme || query).slice(0, 120),
        definition: String(data.definition || '').slice(0, 1200),
        strongHint: String(data.strongHint || '').slice(0, 240),
        entries: Array.isArray(data.entries)
          ? data.entries.slice(0, 12).map((e: Record<string, unknown>) => ({
              reference: String(e.reference || '').slice(0, 80),
              bookName: String(e.bookName || '').slice(0, 60),
              chapter: Math.max(1, Math.round(Number(e.chapter) || 1)),
              verse: Math.max(1, Math.round(Number(e.verse) || 1)),
              excerpt: String(e.excerpt || '').slice(0, 400),
              relevance: String(e.relevance || '').slice(0, 260),
            }))
          : [],
      });
    } catch (err) {
      console.error('AI /concordance error:', err);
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
