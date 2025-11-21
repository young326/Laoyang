
import { GoogleGenAI, Type } from "@google/genai";
import { GeminiTaskResponse, Language } from "../types";

const SYSTEM_INSTRUCTION = `
You are an expert construction project manager and scheduler. 
Your goal is to break down a project description into a logical sequence of tasks for a CPM (Critical Path Method) schedule.
Return a JSON object containing a list of tasks. 
Each task must have an alphanumeric ID (e.g., "A", "B", "T1"), a concise Name, a Duration (in days), and Predecessors (array of IDs).
Ensure the logic is sound (e.g., Foundation before Roof).
`;

export const generateSchedule = async (prompt: string, lang: Language): Promise<GeminiTaskResponse[]> => {
  if (!process.env.API_KEY) {
    console.error("API Key missing");
    throw new Error("API Key is missing. Please set process.env.API_KEY.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const langInstruction = lang === 'zh' 
    ? "IMPORTANT: Return task names in Simplified Chinese (简体中文)." 
    : "IMPORTANT: Return task names in English.";

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Create a project schedule for: ${prompt}. ${langInstruction}`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  name: { type: Type.STRING },
                  duration: { type: Type.NUMBER },
                  predecessors: { 
                    type: Type.ARRAY, 
                    items: { type: Type.STRING } 
                  }
                },
                required: ["id", "name", "duration", "predecessors"]
              }
            }
          }
        }
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");

    const data = JSON.parse(text);
    return data.tasks || [];

  } catch (error) {
    console.error("Gemini Generation Error:", error);
    throw error;
  }
};

export const analyzeRisk = async (tasks: any[], lang: Language): Promise<string> => {
    if (!process.env.API_KEY) return "API Key missing";
    
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const langName = lang === 'zh' ? 'Simplified Chinese (简体中文)' : 'English';

    try {
         const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Analyze this project schedule for risks and suggest optimizations. 
            The Critical Path is highlighted. 
            Schedule Data: ${JSON.stringify(tasks)}
            
            IMPORTANT: Please provide the analysis in ${langName}.`,
             config: {
                systemInstruction: "You are a risk analyst. Be brief, professional, and bulleted."
             }
        });
        return response.text || "No analysis generated.";
    } catch (e) {
        return "Failed to generate analysis.";
    }
}
