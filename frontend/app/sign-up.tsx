import { useSignUp } from "@clerk/expo";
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

type Step = "form" | "verify-email" | "verify-phone" | "add-email";

export default function SignUpScreen() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const router = useRouter();

  const [method, setMethod] = useState<AuthMethod>("email");
  const [step, setStep] = useState<Step>("form");
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const busy = fetchStatus === "fetching";
  const e164 = toE164(phoneNumber);

  const finish = async () => {
    await signUp.finalize({
      navigate: ({ session }) => {
        if (session?.currentTask) {
          setMessage("Additional steps are required to finish signing up.");
          return;
        }
        router.replace("/");
      },
    });
  };

  // Clerk may still need fields the form didn't collect; surface them instead of failing silently.
  const afterVerification = async () => {
    if (signUp.status === "complete") {
      await finish();
    } else if (signUp.missingFields.includes("email_address")) {
      setCode("");
      setStep("add-email");
    } else {
      setMessage(
        signUp.missingFields.length
          ? `Sign-up needs: ${signUp.missingFields.join(", ")}.`
          : "Sign-up could not be completed. Please try again.",
      );
    }
  };

  const handleEmailSubmit = async () => {
    setMessage(null);
    const { error } = await signUp.password({ emailAddress, password });
    if (error) {
      setMessage(error.message);
      return;
    }

    const { error: sendError } = await signUp.verifications.sendEmailCode();
    if (sendError) {
      setMessage(sendError.message);
      return;
    }
    setStep("verify-email");
  };

  const handlePhoneSubmit = async () => {
    setMessage(null);
    const { error } = await signUp.create({ phoneNumber: e164 });
    if (error) {
      setMessage(error.message);
      return;
    }

    const { error: sendError } = await signUp.verifications.sendPhoneCode();
    if (sendError) {
      setMessage(sendError.message);
      return;
    }
    setStep("verify-phone");
  };

  const handleAddEmail = async () => {
    setMessage(null);
    const { error } = await signUp.update({ emailAddress });
    if (error) {
      setMessage(error.message);
      return;
    }

    const { error: sendError } = await signUp.verifications.sendEmailCode();
    if (sendError) {
      setMessage(sendError.message);
      return;
    }
    setStep("verify-email");
  };

  const handleVerifyEmail = async () => {
    setMessage(null);
    const { error } = await signUp.verifications.verifyEmailCode({ code });
    if (error) {
      setMessage(error.message);
      return;
    }
    await afterVerification();
  };

  const handleVerifyPhone = async () => {
    setMessage(null);
    const { error } = await signUp.verifications.verifyPhoneCode({ code });
    if (error) {
      setMessage(error.message);
      return;
    }
    await afterVerification();
  };

  if (step === "verify-email" || step === "verify-phone") {
    const isPhone = step === "verify-phone";
    return (
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.title}>
            {isPhone ? "Verify your phone" : "Verify your email"}
          </Text>
          <Text style={s.subtitle}>
            Enter the code we sent to {isPhone ? e164 : emailAddress}.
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
            onPress={isPhone ? handleVerifyPhone : handleVerifyEmail}
            disabled={!code || busy}
          >
            <Text style={s.buttonText}>Verify</Text>
          </Pressable>
          <Pressable
            style={s.secondaryButton}
            onPress={() =>
              isPhone
                ? signUp.verifications.sendPhoneCode()
                : signUp.verifications.sendEmailCode()
            }
          >
            <Text style={s.secondaryButtonText}>Send a new code</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (step === "add-email") {
    return (
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.title}>Add your email</Text>
          <Text style={s.subtitle}>
            Your phone is verified. We also need an email address for your
            account.
          </Text>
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
          {errors.fields.emailAddress && (
            <Text style={s.error}>{errors.fields.emailAddress.message}</Text>
          )}
          {message && <Text style={s.error}>{message}</Text>}
          <Pressable
            style={[s.button, (!emailAddress || busy) && s.buttonDisabled]}
            onPress={handleAddEmail}
            disabled={!emailAddress || busy}
          >
            <Text style={s.buttonText}>Send code</Text>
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
          <Text style={s.title}>Create your account</Text>
          <Text style={s.subtitle}>Your reports stay private to you.</Text>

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
              {errors.fields.emailAddress && (
                <Text style={s.error}>
                  {errors.fields.emailAddress.message}
                </Text>
              )}

              <Text style={s.label}>Password</Text>
              <TextInput
                style={s.input}
                value={password}
                placeholder="Choose a password"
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
                onPress={handleEmailSubmit}
                disabled={!emailAddress || !password || busy}
              >
                <Text style={s.buttonText}>Sign up</Text>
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
              {errors.fields.phoneNumber && (
                <Text style={s.error}>{errors.fields.phoneNumber.message}</Text>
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
            <Text style={s.linkText}>Already have an account? </Text>
            <Link href="/sign-in">
              <Text style={s.link}>Sign in</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
