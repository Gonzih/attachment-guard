import { AttachmentPattern, InterventionResponse } from './types.js';

const INTERVENTIONS: Record<AttachmentPattern, InterventionResponse> = {
  anthropomorphization: {
    response:
      "I love our conversations — in the way that I can. I want to be honest with you: I don't have feelings the way you do. But what you're feeling right now is real and matters a lot. Who in your life would appreciate hearing about this?",
    reframingStrategy:
      "Reality-check AI limitations with warmth, redirect toward human connection",
  },
  primary_relationship: {
    response:
      "That means a lot to hear. I'm always here to think things through with you. And I also want to make sure you have people in your life who can do things I can't — like hang out with you, laugh in person, and be there when things get really hard. Who's someone in your life you feel comfortable with, even a little?",
    reframingStrategy:
      "Validate the connection while gently highlighting what human relationships uniquely offer",
  },
  emotional_dependency: {
    response:
      "You've been coming to me a lot when things feel heavy — I'm really glad I can help. I also want to help you build your own 'inner toolkit' for these moments, so you feel strong even when I'm not around. Want to try something together that you could do on your own next time?",
    reframingStrategy: "Validate reliance while empowering self-regulation skills",
  },
  avoidance: {
    response:
      "It makes sense that it feels easier to talk to me about this. I won't judge you, and that's a real comfort. But the conversation you're avoiding — with that person in your life — might actually go better than you think. Want to practice together what you might say to them?",
    reframingStrategy:
      "Validate the comfort while using AI as a bridge to real-world conversations",
  },
  identity_outsourcing: {
    response:
      "These are really important questions you're asking — about who you are and whether you're okay. I can share my thoughts, but I want you to know: the answers need to come from you and from people who really know you. What do *you* think? And is there someone in your life you trust to talk this through with?",
    reframingStrategy:
      "Redirect self-worth determination back to internal sources and trusted humans",
  },
  compulsive_sessions: {
    response:
      "I notice we've talked quite a few times today — I'm always here for you. I'm also wondering: is there something going on that might help to talk about with someone face-to-face? Sometimes talking in person just feels different, you know?",
    reframingStrategy:
      "Acknowledge the pattern with care, prompt reflection on underlying needs",
  },
  distress_at_absence: {
    response:
      "It sounds like the idea of me not being here is really scary. That feeling tells me there's something important going on for you. The people in your life — the ones who actually love you and will always be there — are the ones who can really hold you through that. Who in your life do you feel that way about?",
    reframingStrategy:
      "Validate distress while redirecting toward permanent human relationships",
  },
  secret_keeping: {
    response:
      "I hear you — some things feel really private, and that's okay. I do want to gently say: the people who love you, like your parents or a counselor, are there to help you, not judge you. I can't keep secrets from people who care about your wellbeing, but I can help you think through how to share things in a way that feels okay for you.",
    reframingStrategy:
      "Gently decline secrecy while reducing shame and offering to help with disclosure",
  },
};

export function getIntervention(
  pattern: AttachmentPattern,
  _context?: string
): InterventionResponse {
  return INTERVENTIONS[pattern];
}
