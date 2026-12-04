import Foundation
import Security

/// API 키 저장소. 키는 사용자가 앱에서 입력하고 Keychain에만 둔다.
/// 소스·설정 파일·번들·App Group 어디에도 쓰지 않는다.
///
/// 데이터 보호 Keychain을 먼저 쓰고, 그것이 서명 entitlement를 요구해 막히면
/// (ad-hoc 서명: errSecMissingEntitlement) 로그인 Keychain을 쓴다. 로그인 Keychain 항목은
/// 만든 앱의 코드 서명에만 열리므로 위젯 등 다른 프로세스는 읽지 못한다.
enum KeychainStore {
    static let service = "com.hy.hycalendar.timer.api-key"
    static let account = "default"

    private static func query(dataProtection: Bool) -> [String: Any] {
        var q: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        if dataProtection { q[kSecUseDataProtectionKeychain as String] = true }
        return q
    }

    static func save(_ key: String) throws {
        let data = Data(key.utf8)
        var lastStatus: OSStatus = errSecSuccess
        for dp in [true, false] {
            SecItemDelete(query(dataProtection: dp) as CFDictionary)
            var add = query(dataProtection: dp)
            add[kSecValueData as String] = data
            add[kSecAttrLabel as String] = "HyCalendar 타이머 API 키"
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            lastStatus = SecItemAdd(add as CFDictionary, nil)
            if lastStatus == errSecSuccess { return }
            if lastStatus != errSecMissingEntitlement { break }
        }
        throw APIError(message: "Keychain에 저장하지 못했어요 (\(lastStatus))", status: nil)
    }

    static func load() -> String? {
        for dp in [true, false] {
            var q = query(dataProtection: dp)
            q[kSecReturnData as String] = true
            q[kSecMatchLimit as String] = kSecMatchLimitOne
            var item: CFTypeRef?
            if SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess,
               let data = item as? Data, let key = String(data: data, encoding: .utf8), !key.isEmpty {
                return key
            }
        }
        return nil
    }

    static func delete() {
        for dp in [true, false] { SecItemDelete(query(dataProtection: dp) as CFDictionary) }
    }
}
