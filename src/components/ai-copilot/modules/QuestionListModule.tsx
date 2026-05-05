import React from 'react';
import QuestionCard from './QuestionCard';
import { getQuestionSignature } from "@/lib/ai/utils/normalization";

interface QuestionListModuleProps {
  questions: any[];
  onSelectQuestion?: (question: any, isSelected: boolean) => void;
  selectedQuestionTexts?: Set<string>;
  existingSignatures?: Set<string>;
}

export const QuestionListModule: React.FC<QuestionListModuleProps> = ({ 
  questions, 
  onSelectQuestion,
  selectedQuestionTexts,
  existingSignatures 
}) => {
  if (!questions || questions.length === 0) return null;

  return (
    <div className="space-y-2 mt-4">
      {questions.map((q, i) => {
        const signature = getQuestionSignature(q.text);
        const isInBank = existingSignatures?.has(signature);
        const isSelected = selectedQuestionTexts?.has(q.text) ?? false;

        return (
          <QuestionCard 
            key={i}
            question={q}
            index={i}
            isInBank={isInBank}
            isSelected={isSelected}
            onSelect={(selected) => onSelectQuestion?.(q, selected)}
          />
        );
      })}
    </div>
  );
};

export default QuestionListModule;
