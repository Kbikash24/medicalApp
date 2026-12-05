import { useSignIn } from "@clerk/expo";
import { Link, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AuthMethodToggle, { AuthMethod } from "../components/AuthMethodToggle";
import GoogleSignInButton from "../components/GoogleSignInButton";
import { authStyles as s } from "../lib/authStyles";
import { toE164 } from "../lib/phone";

export default function SignInScreen() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const router = useRouter();

  const [method, setMethod] = useState<AuthMethod>("email");
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneCodeSent, setPhoneCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const busy = fetchStatus === "fetching";
  const needsEmailCode = signIn.status === "needs_client_trust";
  const e164 = toE164(phoneNumber);

  const finish = async () => {
    await signIn.finalize({
      navigate: ({ session }) => {
        if (session?.currentTask) {
          setMessage("Additional steps are required to finish signing in.");
          return;
        }
        router.replace("/");
      },
    });
  };

  const handlePasswordSubmit = async () => {
    setMessage(null);
    const { error } = await signIn.password({ emailAddress, password });
    if (error) {
      setMessage(error.message);
      return;
    }

    if (signIn.status === "complete") {
      await finish();
    } else if (signIn.status === "needs_client_trust") {
      await signIn.mfa.sendEmailCode();
    } else {
      setMessage("Sign-in could not be completed. Please try again.");
    }
  };

  const handleEmailCodeVerify = async () => {
    setMessage(null);
    await signIn.mfa.verifyEmailCode({ code });

    if (signIn.status === "complete") {
      await finish();
    } else {
      setMessage("That code didn't work. Please try again.");
    }
  };

  const handlePhoneSubmit = async () => {
    setMessage(null);
    const { error } = await signIn.create({ identifier: e164 });
    if (error) {
      setMessage(error.message);
      return;
    }

    const { error: sendError } = await signIn.phoneCode.sendCode({
      phoneNumber: e164,
    });
    if (sendError) {
      setMessage(sendError.message);
      return;
    }
    setPhoneCodeSent(true);
  };

  const handlePhoneCodeVerify = async () => {
    setMessage(null);
    const { error } = await signIn.phoneCode.verifyCode({ code });
    if (error) {
      setMessage(error.message);
      return;
    }

    if (signIn.status === "complete") {
      await finish();
    } else {
      setMessage("Sign-in could not be completed. Please try again.");
    }
  };

  const startOver = async () => {
    await signIn.reset();
    setPhoneCodeSent(false);
    setCode("");
    setMessage(null);
  };

  if (phoneCodeSent || needsEmailCode) {
    return (
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.title}>Verify your account</Text>
          <Text style={s.subtitle}>
            {phoneCodeSent
              ? `Enter the code we texted to ${e164}.`
              : "Enter the code we emailed you."}
          </Text>
          <TextInput
            style={s.input}
            value={code}
            placeholder="Verification code"
            placeholderTextColor="#6b7280"
            onChangeText={setCode}
            keyboardType="numeric"
          />
          {errors.fields.code && (
            <Text style={s.error}>{errors.fields.code.message}</Text>
          )}
          {message && <Text style={s.error}>{message}</Text>}
          <Pressable
            style={[s.button, (!code || busy) && s.buttonDisabled]}
            onPress={
              phoneCodeSent ? handlePhoneCodeVerify : handleEmailCodeVerify
            }
            disabled={!code || busy}
          >
            <Text style={s.buttonText}>Verify</Text>
          </Pressable>
          <Pressable
            style={s.secondaryButton}
            onPress={() =>
              phoneCodeSent
                ? signIn.phoneCode.sendCode({ phoneNumber: e164 })
                : signIn.mfa.sendEmailCode()
            }
          >
            <Text style={s.secondaryButtonText}>Send a new code</Text>
          </Pressable>
          <Pressable style={s.secondaryButton} onPress={startOver}>
            <Text style={s.secondaryButtonText}>Start over</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
        >
          <Image
            source={require("../assets/images/icon.png")}
            style={s.logo}
            resizeMode="contain"
          />
          <Text style={s.title}>Welcome back</Text>
          <Text style={s.subtitle}>Sign in to SvasthPlus</Text>

          <GoogleSignInButton />

          <AuthMethodToggle
            method={method}
            onChange={(m) => {
              setMethod(m);
              setMessage(null);
            }}
          />

          {method === "email" ? (
            <>
              <Text style={s.label}>Email address</Text>
              <TextInput
                style={s.input}
                autoCapitalize="none"
                autoComplete="email"
                value={emailAddress}
                placeholder="you@example.com"
                placeholderTextColor="#6b7280"
                onChangeText={setEmailAddress}
                keyboardType="email-address"
              />
              {errors.fields.identifier && (
                <Text style={s.error}>{errors.fields.identifier.message}</Text>
              )}

              <Text style={s.label}>Password</Text>
              <TextInput
                style={s.input}
                value={password}
                placeholder="Your password"
                placeholderTextColor="#6b7280"
                secureTextEntry
                onChangeText={setPassword}
              />
              {errors.fields.password && (
                <Text style={s.error}>{errors.fields.password.message}</Text>
              )}
              {message && <Text style={s.error}>{message}</Text>}

              <Pressable
                style={[
                  s.button,
                  (!emailAddress || !password || busy) && s.buttonDisabled,
                ]}
                onPress={handlePasswordSubmit}
                disabled={!emailAddress || !password || busy}
              >
                <Text style={s.buttonText}>Sign in</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={s.label}>Phone number</Text>
              <TextInput
                style={s.input}
                autoComplete="tel"
                value={phoneNumber}
                placeholder="9876543210"
                placeholderTextColor="#6b7280"
                onChangeText={setPhoneNumber}
                keyboardType="phone-pad"
              />
              <Text style={s.hint}>
                10-digit Indian number, or include your country code (+44...).
              </Text>
              {errors.fields.identifier && (
                <Text style={s.error}>{errors.fields.identifier.message}</Text>
              )}
              {message && <Text style={s.error}>{message}</Text>}

              <Pressable
                style={[s.button, (!phoneNumber || busy) && s.buttonDisabled]}
                onPress={handlePhoneSubmit}
                disabled={!phoneNumber || busy}
              >
                <Text style={s.buttonText}>Send code</Text>
              </Pressable>
            </>
          )}

          <View style={s.linkRow}>
            <Text style={s.linkText}>Don't have an account? </Text>
            <Link href="/sign-up">
              <Text style={s.link}>Sign up</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
