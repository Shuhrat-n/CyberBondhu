
package com.cyberbondhu.demo.vault;

public record VaultEntryRequest(String siteName, String siteUrl, String accountUsername,
                                String encryptedPassword, String salt, String iv) {}
