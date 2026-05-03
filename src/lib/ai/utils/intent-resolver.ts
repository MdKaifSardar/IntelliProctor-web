import { AITask } from "../prompts";

/**
 * INTENT RESOLVER (The "What")
 * Detects which prompt modules are required based on keywords.
 */
export function resolveIntent(prompt: string): AITask[] {
    const p = prompt.toLowerCase();
    const tasks: AITask[] = [];

    // 1. Code Generation Signal
    if (['code', 'python', 'java', 'js', 'function', 'signature', 'algorithm', 'program', 'tree', 'list', 'implement'].some(k => p.includes(k))) {
        tasks.push("CODE");
    }

    // 2. MCQ Signal
    if (['mcq', 'choice', 'option', 'select', 'quiz'].some(k => p.includes(k))) {
        tasks.push("MCQ");
    }

    // 3. Syllabus Signal
    if (['syllabus', 'topics', 'curriculum', 'learn', 'study'].some(k => p.includes(k))) {
        tasks.push("SYLLABUS");
    }

    // 4. Text Signal
    if (['explain', 'text', 'theory', 'essay', 'describe'].some(k => p.includes(k))) {
        tasks.push("TEXT");
    }

    // Default to CHAT if nothing specific found
    if (tasks.length === 0) tasks.push("CHAT");

    return tasks;
}

/**
 * CONTEXT RESOLVER (The "Where")
 * Maps referential phrases to a relative index in history (0 to 3).
 * Returns null if no reference detected.
 */
export function resolveContextIndex(prompt: string, historyCount: number): number | null {
    const p = prompt.toLowerCase();

    // 1. Explicit Index Mapping (Backwards from newest)
    // History is assumed to be chronological [Older, ..., Newest]
    // Indices relative to the end: 0 = newest AI, 1 = user prompt before that, 2 = AI before that...
    
    if (['last one', 'previous', 'that question', 'the last question', 'just generated'].some(k => p.includes(k))) {
        return 0; // Most recent AI response
    }

    if (['before that', 'previous to that', 'the one before'].some(k => p.includes(k))) {
        return 2; // Two steps back in history (the AI response before the last one)
    }

    if (['first one', 'initial', 'start'].some(k => p.includes(k))) {
        // Return oldest message if history exists
        return Math.max(0, historyCount - 1);
    }

    return null;
}
