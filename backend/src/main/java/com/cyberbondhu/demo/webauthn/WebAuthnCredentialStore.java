package com.cyberbondhu.demo.webauthn;

import com.cyberbondhu.demo.model.User;
import com.cyberbondhu.demo.repository.UserRepository;
import com.yubico.webauthn.CredentialRepository;
import com.yubico.webauthn.RegisteredCredential;
import com.yubico.webauthn.data.ByteArray;
import com.yubico.webauthn.data.PublicKeyCredentialDescriptor;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.nio.ByteBuffer;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
@Component
@RequiredArgsConstructor
public class WebAuthnCredentialStore implements CredentialRepository {
    private final WebAuthnCredentialRepository creds;
    private final UserRepository users;

    // user handle = the user's id as 8 bytes (opaque, no personal data)
    static ByteArray handleFor(Long userId) {
        return new ByteArray(ByteBuffer.allocate(8).putLong(userId).array());
    }
    private static Long idFrom(ByteArray handle) {
        byte[] b = handle.getBytes();
        return b.length == 8 ? ByteBuffer.wrap(b).getLong() : null;
    }
    private static ByteArray b64(String s) {
        try { return ByteArray.fromBase64Url(s); } catch (Exception e) { throw new IllegalStateException(e); }
    }

    @Override
    public Set<PublicKeyCredentialDescriptor> getCredentialIdsForUsername(String username) {
        return users.findByEmail(username).map(u -> creds.findByUserId(u.getId()).stream()
                .map(c -> PublicKeyCredentialDescriptor.builder().id(b64(c.getCredentialId())).build())
                .collect(Collectors.toSet())).orElse(Set.of());
    }

    @Override
    public Optional<ByteArray> getUserHandleForUsername(String username) {
        return users.findByEmail(username).map(u -> handleFor(u.getId()));
    }

    @Override
    public Optional<String> getUsernameForUserHandle(ByteArray userHandle) {
        Long id = idFrom(userHandle);
        return id == null ? Optional.empty() : users.findById(id).map(User::getEmail);
    }

    @Override
    public Optional<RegisteredCredential> lookup(ByteArray credentialId, ByteArray userHandle) {
        Long uid = idFrom(userHandle);
        if (uid == null) return Optional.empty();
        return creds.findByCredentialId(credentialId.getBase64Url())
                .filter(c -> c.getUserId().equals(uid)).map(this::toRegistered);
    }

    @Override
    public Set<RegisteredCredential> lookupAll(ByteArray credentialId) {
        return creds.findByCredentialId(credentialId.getBase64Url()).map(this::toRegistered)
                .map(Set::of).orElse(Set.of());
    }

    private RegisteredCredential toRegistered(WebAuthnCredential c) {
        return RegisteredCredential.builder()
                .credentialId(b64(c.getCredentialId()))
                .userHandle(handleFor(c.getUserId()))
                .publicKeyCose(b64(c.getPublicKey()))
                .signatureCount(c.getSignCount())
                .build();
    }
}