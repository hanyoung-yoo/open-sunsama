import * as React from "react";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Button,
  Input,
  Label,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import type { CreateApiKeyInput, ApiKeyScope } from "@open-sunsama/types";

interface FormData {
  name: string;
  expiresAt: string;
  scopes: {
    "tasks:read": boolean;
    "tasks:write": boolean;
    "time-blocks:read": boolean;
    "time-blocks:write": boolean;
    "calendar:read": boolean;
    "ideas:read": boolean;
    "ideas:write": boolean;
  };
}

const AVAILABLE_SCOPES = [
  { id: "tasks:read", label: "할 일 조회", description: "할 일 보기" },
  { id: "tasks:write", label: "할 일 수정", description: "할 일 만들기·수정·삭제" },
  { id: "time-blocks:read", label: "타임블록 조회", description: "타임블록 보기" },
  { id: "time-blocks:write", label: "타임블록 수정", description: "타임블록 만들기·수정·삭제" },
  { id: "calendar:read", label: "캘린더 조회", description: "연결된 캘린더의 일정 보기" },
  { id: "ideas:read", label: "아이디어 조회", description: "아이디어 보드, 열, 카드, 체크리스트 보기" },
  { id: "ideas:write", label: "아이디어 수정", description: "아이디어 만들기·수정·삭제" },
] as const;

interface ApiKeyFormProps {
  open: boolean;
  isLoading: boolean;
  onClose: () => void;
  onSubmit: (data: CreateApiKeyInput) => Promise<void>;
}

export function ApiKeyForm({
  open,
  isLoading,
  onClose,
  onSubmit,
}: ApiKeyFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    defaultValues: {
      name: "",
      expiresAt: "",
      scopes: {
        "tasks:read": true,
        "tasks:write": false,
        "time-blocks:read": true,
        "time-blocks:write": false,
        "calendar:read": false,
        "ideas:read": false,
        "ideas:write": false,
      },
    },
  });

  const watchedScopes = watch("scopes");

  const handleFormSubmit = async (data: FormData) => {
    const selectedScopes = Object.entries(data.scopes)
      .filter(([_, enabled]) => enabled)
      .map(([scope]) => scope);

    const input: CreateApiKeyInput = {
      name: data.name,
      scopes: selectedScopes as ApiKeyScope[],
      expiresAt: data.expiresAt || null,
    };

    await onSubmit(input);
  };

  const handleClose = () => {
    onClose();
    setTimeout(() => reset(), 200);
  };

  const toggleScope = (scopeId: keyof FormData["scopes"]) => {
    setValue(`scopes.${scopeId}`, !watchedScopes[scopeId]);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>API 키 만들기</DialogTitle>
          <DialogDescription>
            외부 앱에서 HyCalendar에 접근할 새 API 키를 만들어요
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(handleFormSubmit)}>
          <div className="space-y-4 py-4">
            {/* Name Input */}
            <div className="space-y-2">
              <Label htmlFor="name">키 이름 *</Label>
              <Input
                id="name"
                placeholder="예: 내 연동"
                {...register("name", { required: "이름을 입력해 주세요" })}
                disabled={isLoading}
              />
              {errors.name && (
                <p className="text-sm text-destructive">{errors.name.message}</p>
              )}
              <p className="text-xs text-muted-foreground">
                이 키를 알아볼 수 있는 이름을 지어 주세요
              </p>
            </div>

            {/* Expiration Date */}
            <div className="space-y-2">
              <Label htmlFor="expiresAt">만료일 (선택)</Label>
              <Input
                id="expiresAt"
                type="date"
                {...register("expiresAt")}
                disabled={isLoading}
                min={new Date().toISOString().split("T")[0]}
              />
              <p className="text-xs text-muted-foreground">
                비워 두면 만료되지 않아요
              </p>
            </div>

            {/* Scopes */}
            <div className="space-y-2">
              <Label>권한</Label>
              <div className="grid gap-2">
                {AVAILABLE_SCOPES.map((scope) => (
                  <label
                    key={scope.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors",
                      watchedScopes[scope.id as keyof FormData["scopes"]]
                        ? "border-primary bg-primary/5"
                        : "hover:bg-muted/50"
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300"
                      checked={watchedScopes[scope.id as keyof FormData["scopes"]]}
                      onChange={() => toggleScope(scope.id as keyof FormData["scopes"])}
                      disabled={isLoading}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{scope.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {scope.description}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isLoading}
            >
              취소
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              키 만들기
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
