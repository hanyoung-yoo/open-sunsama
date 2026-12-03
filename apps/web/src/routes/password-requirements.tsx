import { Check } from "lucide-react";

export const PASSWORD_REQUIREMENTS = [
  { label: "8자 이상", test: (pwd: string) => pwd.length >= 8 },
  { label: "대문자 1개 이상", test: (pwd: string) => /[A-Z]/.test(pwd) },
  { label: "소문자 1개 이상", test: (pwd: string) => /[a-z]/.test(pwd) },
  { label: "숫자 1개 이상", test: (pwd: string) => /[0-9]/.test(pwd) },
];

interface PasswordRequirementsListProps {
  password: string;
}

export function PasswordRequirementsList({ password }: PasswordRequirementsListProps) {
  if (!password) return null;
  
  return (
    <div className="mt-2 space-y-1">
      {PASSWORD_REQUIREMENTS.map((req, index) => {
        const passed = req.test(password);
        return (
          <div
            key={index}
            className={`flex items-center gap-2 text-sm ${
              passed ? "text-green-600" : "text-muted-foreground"
            }`}
          >
            <Check
              className={`h-3 w-3 ${passed ? "opacity-100" : "opacity-30"}`}
            />
            {req.label}
          </div>
        );
      })}
    </div>
  );
}
