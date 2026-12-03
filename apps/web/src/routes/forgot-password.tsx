import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { Loader2, ArrowLeft, Mail, CheckCircle2 } from "lucide-react";
import { AuthLayout, AuthHeader, AuthFooter } from "@/components/layout/auth-layout";
import { Button, Input, Label } from "@/components/ui";
import { getApi } from "@/lib/api";

interface ForgotPasswordForm {
  email: string;
}

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSubmitted, setIsSubmitted] = React.useState(false);
  const [submittedEmail, setSubmittedEmail] = React.useState("");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordForm>();

  const onSubmit = async (data: ForgotPasswordForm) => {
    setIsLoading(true);
    try {
      const api = getApi();
      await api.auth.requestPasswordReset(data.email);
      setSubmittedEmail(data.email);
      setIsSubmitted(true);
    } catch {
      // Even on error, show success message to prevent email enumeration
      setSubmittedEmail(data.email);
      setIsSubmitted(true);
    } finally {
      setIsLoading(false);
    }
  };

  if (isSubmitted) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center space-y-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/20">
            <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">이메일을 확인하세요</h1>
          <p className="text-sm text-muted-foreground max-w-[300px]">
            <strong>{submittedEmail}</strong> 계정이 있다면 비밀번호 재설정 링크를 보냈어요.
          </p>
          <p className="text-xs text-muted-foreground">
            메일이 오지 않았나요? 스팸함을 확인하거나 다시 시도해 주세요.
          </p>
        </div>

        <div className="space-y-2 mt-4">
          <Button
            variant="outline"
            size="sm"
            className="w-full h-9 text-[13px]"
            onClick={() => setIsSubmitted(false)}
          >
            다른 이메일로 다시 시도
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="w-full h-9 text-[13px]"
            onClick={() => navigate({ to: "/login" })}
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            로그인으로 돌아가기
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthHeader
        title="비밀번호를 잊으셨나요?"
        description="이메일 주소를 입력하면 재설정 링크를 보내드려요"
      />

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="email">이메일</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="email"
              type="email"
              placeholder="name@example.com"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect="off"
              disabled={isLoading}
              className="pl-10"
              {...register("email", {
                required: "이메일을 입력해 주세요",
                pattern: {
                  value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                  message: "올바른 이메일 주소가 아니에요",
                },
              })}
            />
          </div>
          {errors.email && (
            <p className="text-sm text-destructive">{errors.email.message}</p>
          )}
        </div>

        <Button type="submit" disabled={isLoading} className="w-full h-9 text-[13px]">
          {isLoading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          재설정 링크 보내기
        </Button>
      </form>

      <AuthFooter>
        <Button
          variant="link"
          className="text-sm text-muted-foreground p-0 h-auto"
          onClick={() => navigate({ to: "/login" })}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          로그인으로 돌아가기
        </Button>
      </AuthFooter>
    </AuthLayout>
  );
}
