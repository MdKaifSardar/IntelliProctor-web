import QuestionShell from './QuestionShell';
import McqContent from './McqContent';
import MultiSelectContent from './MultiSelectContent';
import CodeContent from './CodeContent';
import TextContent from './TextContent';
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

  const renderContent = (q: any) => {
    switch (q.type) {
      case "MCQ": return <McqContent data={q} />;
      case "MULTI_SELECT": return <MultiSelectContent data={q} />;
      case "CODE": return <CodeContent data={q} />;
      default: return <TextContent data={q} />;
    }
  };

  return (
    <div className="space-y-3 mt-4">
      {questions.map((q, i) => {
        const signature = getQuestionSignature(q.text);
        const isInBank = existingSignatures?.has(signature);
        const isSelected = selectedQuestionTexts?.has(q.text) ?? false;

        return (
          <QuestionShell 
            key={i}
            question={q}
            index={i}
            isInBank={isInBank}
            isSelected={isSelected}
            onSelect={(selected) => onSelectQuestion?.(q, selected)}
          >
            {renderContent(q)}
          </QuestionShell>
        );
      })}
    </div>
  );
};

export default QuestionListModule;
