import { type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { ChevronRight } from "lucide-react";

export type Section = {
  id: string;
  title: string;
  icon: ReactNode;
  content: string[];
};

type Props = {
  section: Section;
  isOpen: boolean;
  onToggle: (id: string) => void;
};

export default function AccordionSection({ section, isOpen, onToggle }: Props) {
  return (
    <Card className="ark-card">
      <button
        className="w-full flex justify-between items-center p-4 text-left"
        onClick={() => onToggle(section.id)}
      >
        <span className="flex items-center gap-2 text-[#5bb8c0] font-bold text-lg">
          {section.icon}
          {section.title}
        </span>
        <ChevronRight
          className={`w-5 h-5 text-gray-400 transition-transform ${
            isOpen ? "rotate-90" : ""
          }`}
        />
      </button>
      {isOpen && (
        <CardContent className="pb-4 px-6">
          <ul className="space-y-2 text-sm text-gray-300 list-disc pl-5">
            {section.content.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
