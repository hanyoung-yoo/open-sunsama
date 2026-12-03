import * as React from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { Loader2, Eye, EyeOff, ArrowLeft } from "lucide-react";
import { AuthLayout, AuthHeader, AuthFooter } from "@/components/layout/auth-layout";
import { Button, Input, Label } from "@/components/ui";
import { toast } from "@/hooks/use-toast";
import { getApi } from "@/lib/api";
import { PasswordRequirementsList } from "./password-requirements";
import { ResetPasswordSuccessState, ResetPasswordErrorState } from "./reset-password-states";

interface ResetPasswordForm {
  newPassword: string;
  confirmPassword: string;
}

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/reset-password" });
  const token = (search as { token?: string })?.token || "";
  
  const [isLoading, setIsLoading] = React.useState(false);
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [resetStatus, setResetStatus] = React.useState<"form" | "success" | "error">("form");
  const [errorMessage, setErrorMessage] = React.useState("");

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetPasswordForm>({
    defaultValues: {
      newPassword: "",
      confirmPassword: "",
    },
  });

  const newPassword = watch("newPassword");

  // Check for token on mount
  React.useEffect(() => {
    if (!token) {
      setResetStatus("error");
      setErrorMessage("재설정 토큰이 없거나 올바르지 않아요. 비밀번호 재설정 링크를 다시 요청해 주세요.");
    }
  }, [token]);

  const onSubmit = async (data: ResetPasswordForm) => {
    if (!token) {
      setResetStatus("error");
      setErrorMessage("재설정 토큰이 없거나 올바르지 않아요.");
      return;
    }

    if (data.newPassword !== data.confirmPassword) {
      toast({
        variant: "destructive",
        title: "비밀번호가 일치하지 않아요",
        description: "새 비밀번호와 확인 입력이 같아야 해요.",
      });
      return;
    }

    setIsLoading(true);
    try {
      const api = getApi();
      await api.auth.resetPassword(token, data.newPassword);
      setResetStatus("success");
    } catch (error) {
      setResetStatus("error");
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "비밀번호를 재설정하지 못했어요. 링크가 올바르지 않거나 만료됐을 수 있어요."
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Success state
  if (resetStatus === "success") {
    return (
      <ResetPasswordSuccessState
        onNavigateToLogin={() => navigate({ to: "/login" })}
      />
    );
  }

  // Error state
  if (resetStatus === "error") {
    return (
      <ResetPasswordErrorState
        errorMessage={errorMessage}
        onNavigateToForgotPassword={() => navigate({ to: "/forgot-password" })}
        onNavigateToLogin={() => navigate({ to: "/login" })}
      />
    );
  }

  // Form state
  return (
    <AuthLayout>
      <AuthHeader
        title="비밀번호 재설정"
        description="새 비밀번호를 입력하세요"
      />

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4">
        {/* New Password */}
        <div className="grid gap-2">
          <Label htmlFor="newPassword">새 비밀번호</Label>
          <div className="relative">
            <Input
              id="newPassword"
              type={showNewPassword ? "text" : "password"}
              placeholder="새 비밀번호 입력"
              autoComplete="new-password"
              disabled={isLoading}
              {...register("newPassword", {
                required: "새 비밀번호를 입력해 주세요",
                minLength: {
                  value: 8,
                  message: "비밀번호는 8자 이상이어야 해요",
                },
                validate: {
                  hasUppercase: (value) =>
                    /[A-Z]/.test(value) ||
                    "대문자를 하나 이상 포함해야 해요",
                  hasLowercase: (value) =>
                    /[a-z]/.test(value) ||
                    "소문자를 하나 이상 포함해야 해요",
                  hasNumber: (value) =>
                    /[0-9]/.test(value) ||
                    "숫자를 하나 이상 포함해야 해요",
                },
              })}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
              onClick={() => setShowNewPassword(!showNewPassword)}
            >
              {showNewPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
          {errors.newPassword && (
            <p className="text-sm text-destructive">
              {errors.newPassword.message}
            </p>
          )}

          {/* Password Requirements */}
          <PasswordRequirementsList password={newPassword} />
        </div>

        {/* Confirm Password */}
        <div className="grid gap-2">
          <Label htmlFor="confirmPassword">비밀번호 확인</Label>
          <div className="relative">
            <Input
              id="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              placeholder="새 비밀번호 다시 입력"
              autoComplete="new-password"
              disabled={isLoading}
              {...register("confirmPassword", {
                required: "새 비밀번호를 한 번 더 입력해 주세요",
                validate: (value) =>
                  value === newPassword || "비밀번호가 일치하지 않아요",
              })}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            >
              {showConfirmPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
          {errors.confirmPassword && (
            <p className="text-sm text-destructive">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button type="submit" disabled={isLoading} className="w-full h-9 text-[13px]">
          {isLoading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          비밀번호 재설정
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
