import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { startRegistration } from "@simplewebauthn/browser";
import { KeyRound, Loader2 } from "lucide-react";
import { Button, Input, Label, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { getApi } from "@/lib/api";
import { supportsPasskeys, passkeyError } from "@/lib/passkeys";
import { toast } from "@/hooks/use-toast";

export function PasskeySettings() {
  const queryClient = useQueryClient();
  const [name, setName] = React.useState("");
  const [supported] = React.useState(supportsPasskeys);
  const keys = useQuery({ queryKey: ["auth", "passkeys"], queryFn: () => getApi().auth.listPasskeys() });
  const reportError = (error: unknown) => toast({ variant: "destructive", title: "패스키 요청에 실패했어요", description: passkeyError(error) });
  const add = useMutation({
    mutationFn: async () => {
      const { options, challengeId } = await getApi().auth.passkeyRegistrationOptions();
      const response = await startRegistration({ optionsJSON: options });
      await getApi().auth.verifyPasskeyRegistration({ challengeId, response, name: name.trim() });
    },
    onSuccess: () => {
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["auth", "passkeys"] });
      toast({ title: "패스키를 추가했어요", description: "이제 이 패스키로 로그인할 수 있어요." });
    },
    onError: reportError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => getApi().auth.deletePasskey(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["auth", "passkeys"] });
      toast({ title: "패스키를 삭제했어요" });
    },
    onError: reportError,
  });
  const busy = add.isPending || remove.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>패스키</CardTitle>
        <CardDescription>지문, 얼굴, 보안 키, 1Password 같은 비밀번호 관리자로 로그인해요.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {keys.isPending ? <p className="text-sm text-muted-foreground">패스키 불러오는 중…</p> : keys.isError ? (
          <div role="alert" className="text-sm text-destructive">패스키를 불러올 수 없어요. <Button variant="ghost" size="sm" onClick={() => void keys.refetch()}>다시 시도</Button></div>
        ) : keys.data.length === 0 ? <p className="text-sm text-muted-foreground">추가한 패스키가 없어요. 비밀번호로는 계속 로그인할 수 있어요.</p> : (
          <ul className="divide-y divide-border">
            {keys.data.map((key) => (
              <li key={key.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{key.name}</p>
                  <p className="text-xs text-muted-foreground">{key.lastUsedAt ? `마지막 사용 ${new Date(key.lastUsedAt).toLocaleDateString("ko-KR")}` : `추가 ${new Date(key.createdAt).toLocaleDateString("ko-KR")}`}</p>
                </div>
                <Button type="button" variant="outline" size="sm" disabled={busy} aria-label={`${key.name} 삭제`} onClick={() => remove.mutate(key.id)}>삭제</Button>
              </li>
            ))}
          </ul>
        )}
        {supported ? (
          <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); if (name.trim()) add.mutate(); }}>
            <Label htmlFor="passkey-name">패스키 이름</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input id="passkey-name" name="passkey-name" autoComplete="off" placeholder="예: 1Password, 내 노트북" value={name} maxLength={100} required disabled={busy} onChange={(event) => setName(event.target.value)} />
              <Button type="submit" disabled={busy || !name.trim()} className="shrink-0">
                {add.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <KeyRound className="mr-1.5 h-3.5 w-3.5" />}
                패스키 추가
              </Button>
            </div>
          </form>
        ) : <p className="text-sm text-muted-foreground">패스키를 추가하려면 HTTPS 또는 localhost에서 지원되는 브라우저로 이 계정을 열어 주세요.</p>}
      </CardContent>
    </Card>
  );
}
