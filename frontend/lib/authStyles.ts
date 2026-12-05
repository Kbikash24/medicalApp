import { StyleSheet } from "react-native";

export const authStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f23",
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 22,
    alignSelf: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    color: "#9ca3af",
    textAlign: "center",
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#d1d5db",
  },
  input: {
    backgroundColor: "#1e1e3f",
    borderWidth: 1,
    borderColor: "#2d2d5a",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: "#fff",
  },
  error: {
    color: "#ef4444",
    fontSize: 13,
  },
  button: {
    backgroundColor: "#6366f1",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    padding: 12,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#818cf8",
    fontSize: 15,
    fontWeight: "600",
  },
  linkRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 12,
  },
  linkText: {
    color: "#9ca3af",
    fontSize: 15,
  },
  link: {
    color: "#818cf8",
    fontSize: 15,
    fontWeight: "600",
  },
  toggleRow: {
    flexDirection: "row",
    backgroundColor: "#1e1e3f",
    borderRadius: 12,
    padding: 4,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 10,
  },
  toggleButtonActive: {
    backgroundColor: "#6366f1",
  },
  toggleText: {
    color: "#9ca3af",
    fontSize: 15,
    fontWeight: "600",
  },
  toggleTextActive: {
    color: "#fff",
  },
  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
  },
  googleButtonText: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "600",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#2d2d5a",
  },
  dividerText: {
    marginHorizontal: 12,
    color: "#6b7280",
    fontSize: 14,
  },
  hint: {
    color: "#6b7280",
    fontSize: 12,
  },
});
