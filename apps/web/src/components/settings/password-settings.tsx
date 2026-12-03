import * as React from "react";
import { useForm } from "react-hook-form";
import { Loader2, Eye, EyeOff, Check } from "lucide-react";
import {
  Button,
  Input,
  Label,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { toast } from "@/hooks/use-toast";
import { getApi } from "@/lib/api";

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const PASSWORD_REQUIREMENTS = [
  { label: "8자 이상", test: (p: string) => p.length >= 8 },
  { label: "대문자 1개 이상", test: (p: string) => /[A-Z]/.test(p) },
  { label: "소문자 1개 이상", test: (p: string) => /[a-z]/.test(p) },
  { label: "숫자 1개 이상", test: (p: string) => /[0-9]/.test(p) },
];

interface PasswordInputProps {
  id: string;
  label: string;
  placeholder: string;
  autoComplete: string;
  showPassword: boolean;
  onToggleShow: () => void;
  disabled: boolean;
  error?: string;
  register: ReturnType<typeof useForm<PasswordForm>>["register"];
  registerOptions: Parameters<ReturnType<typeof useForm<PasswordForm>>["register"]>[1];
}

function PasswordInput({
  id,
  label,
  placeholder,
  autoComplete,
  showPassword,
  onToggleShow,
  disabled,
  error,
  register,
  registerOptions,
}: PasswordInputProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={showPassword ? "text" : "password"}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          {...register(id as keyof PasswordForm, registerOptions)}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
          onClick={onToggleShow}
        >
          {showPassword ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </Button>
      </div>
      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}
    </div>
  );
}

export function PasswordSettings() {
  const [isLoading, setIsLoading] = React.useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = React.useState(false);
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<PasswordForm>({
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const newPassword = watch("newPassword");

  const onSubmit = async (data: PasswordForm) => {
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
      await api.auth.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      
      toast({
        title: "비밀번호를 바꿨어요",
        description: "비밀번호를 바꿨어요.",
      });
      
      reset();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "비밀번호를 바꾸지 못했어요",
        description:
          error instanceof Error ? error.message : "비밀번호를 바꿀 수 없어요. 현재 비밀번호를 확인해 주세요.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>비밀번호 변경</CardTitle>
        <CardDescription>
          계정 보호를 위해 비밀번호를 바꿔요
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <PasswordInput
            id="currentPassword"
            label="현재 비밀번호"
            placeholder="현재 비밀번호 입력"
            autoComplete="current-password"
            showPassword={showCurrentPassword}
            onToggleShow={() => setShowCurrentPassword(!showCurrentPassword)}
            disabled={isLoading}
            error={errors.currentPassword?.message}
            register={register}
            registerOptions={{ required: "현재 비밀번호를 입력해 주세요" }}
          />

          <div className="grid gap-2">
            <PasswordInput
              id="newPassword"
              label="새 비밀번호"
              placeholder="새 비밀번호 입력"
              autoComplete="new-password"
              showPassword={showNewPassword}
              onToggleShow={() => setShowNewPassword(!showNewPassword)}
              disabled={isLoading}
              error={errors.newPassword?.message}
              register={register}
              registerOptions={{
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
              }}
            />

            {/* Password Requirements */}
            {newPassword && (
              <div className="mt-2 space-y-1">
                {PASSWORD_REQUIREMENTS.map((req, index) => {
                  const passed = req.test(newPassword);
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
            )}
          </div>

          <PasswordInput
            id="confirmPassword"
            label="새 비밀번호 확인"
            placeholder="새 비밀번호 다시 입력"
            autoComplete="new-password"
            showPassword={showConfirmPassword}
            onToggleShow={() => setShowConfirmPassword(!showConfirmPassword)}
            disabled={isLoading}
            error={errors.confirmPassword?.message}
            register={register}
            registerOptions={{
              required: "새 비밀번호를 한 번 더 입력해 주세요",
              validate: (value) =>
                value === newPassword || "비밀번호가 일치하지 않아요",
            }}
          />

          <div className="flex justify-end">
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}비밀번호 변경
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
