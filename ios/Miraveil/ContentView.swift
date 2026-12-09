import SwiftUI
import WebKit

let miraveilURL = URL(string: ProcessInfo.processInfo.environment["MIRAVEIL_URL"] ?? "https://miraveil.vercel.app")!

struct ContentView: View {
    @State private var loading = true
    @State private var failed = false

    var body: some View {
        ZStack {
            Color(red: 0.02, green: 0.02, blue: 0.04).ignoresSafeArea()
            WebView(url: miraveilURL, loading: $loading, failed: $failed)
                .ignoresSafeArea(edges: .bottom)
            if loading {
                VStack(spacing: 14) {
                    ProgressView().tint(.cyan)
                    Text("Entering the night").font(.caption).foregroundStyle(.gray)
                }
            }
            if failed {
                VStack(spacing: 12) {
                    Text("Miraveil is unreachable").font(.headline)
                    Text("Check your connection, or set MIRAVEIL_URL to your server.")
                        .font(.caption).foregroundStyle(.gray).multilineTextAlignment(.center)
                    Button("Try again") {
                        failed = false
                        loading = true
                        NotificationCenter.default.post(name: .miraveilReload, object: nil)
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding(24)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18))
                .padding(32)
            }
        }
    }
}

extension Notification.Name {
    static let miraveilReload = Notification.Name("miraveilReload")
}

struct WebView: UIViewRepresentable {
    let url: URL
    @Binding var loading: Bool
    @Binding var failed: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        NotificationCenter.default.addObserver(forName: .miraveilReload, object: nil, queue: .main) { _ in
            webView.load(URLRequest(url: url))
        }
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    class Coordinator: NSObject, WKNavigationDelegate {
        let parent: WebView
        init(_ parent: WebView) { self.parent = parent }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            parent.loading = false
            parent.failed = false
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            parent.loading = false
            parent.failed = true
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            parent.loading = false
            parent.failed = true
        }
    }
}
