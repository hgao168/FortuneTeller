import Foundation
import UIKit

enum APIError: LocalizedError {
    case server(String)
    case invalidImage
    case badResponse
    case network(URLError, host: String)
    case transport(String)

    var errorDescription: String? {
        switch self {
        case .server(let msg): return msg
        case .invalidImage: return "Could not read the selected image."
        case .badResponse: return "Unexpected server response."
        case .network(let error, let host):
            switch error.code {
            case .notConnectedToInternet:
                return "No internet connection. Please connect and try again."
            case .timedOut:
                return "The request timed out while contacting \(host)."
            case .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed:
                return "Could not reach \(host). Please try again in a moment."
            case .secureConnectionFailed, .serverCertificateHasBadDate, .serverCertificateUntrusted:
                return "A secure connection to \(host) could not be established."
            default:
                return "Network error (\(error.code.rawValue)) while contacting \(host)."
            }
        case .transport(let msg):
            return msg
        }
    }
}

final class APIClient {
    static let shared = APIClient()

    private let baseURL: URL = {
        if let raw = Bundle.main.object(forInfoDictionaryKey: "BACKEND_BASE_URL") as? String {
            let urlString = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            if !urlString.isEmpty {
                if let url = URL(string: urlString), url.scheme != nil {
                    return url
                }
                if let url = URL(string: "https://\(urlString)") {
                    return url
                }
            }
        }
        // Local default for first-run developer ergonomics.
        return URL(string: "http://localhost:8000")!
    }()

    func analyzePalm(image: UIImage, scope: ReadingScope, userID: String? = nil, invitation: String = "") async throws -> PalmReadingResponse {
        guard let jpeg = image.jpegData(compressionQuality: 0.85) else {
            throw APIError.invalidImage
        }

        var form = MultipartFormData()
        form.appendField("scope", value: scope.rawValue)
        form.appendField("language", value: LanguageRuntime.currentAPILanguageCode)
        if let userID, !userID.isEmpty {
            form.appendField("user_id", value: userID)
        }
        form.appendFile("image", filename: "palm.jpg", data: jpeg)

        return try await postMultipart(path: "analyze-palm", form: form, invitation: invitation)
    }

    func matchPalm(
        imageA: UIImage,
        imageB: UIImage,
        matchType: MatchType,
        personABirth: Date,
        personBBirth: Date,
        invitation: String = ""
    ) async throws -> PalmMatchResponse {
        guard
            let jpegA = imageA.jpegData(compressionQuality: 0.85),
            let jpegB = imageB.jpegData(compressionQuality: 0.85)
        else {
            throw APIError.invalidImage
        }

        var form = MultipartFormData()
        form.appendField("match_type", value: matchType.rawValue)
        form.appendField("language", value: LanguageRuntime.currentAPILanguageCode)
        form.appendField("person_a_birth", value: APIClient.isoFormatter.string(from: personABirth))
        form.appendField("person_b_birth", value: APIClient.isoFormatter.string(from: personBBirth))
        form.appendFile("image_a", filename: "palm-a.jpg", data: jpegA)
        form.appendFile("image_b", filename: "palm-b.jpg", data: jpegB)

        return try await postMultipart(path: "match-palm", form: form, invitation: invitation)
    }

    // MARK: - Private

    private static let isoFormatter: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    private func postMultipart<T: Decodable>(path: String, form: MultipartFormData, invitation: String) async throws -> T {
        let requestURL = baseURL.appendingPathComponent(path)
        var request = URLRequest(url: requestURL)
        request.httpMethod = "POST"
        let code = invitation.trimmingCharacters(in: .whitespacesAndNewlines)
        if !code.isEmpty {
            request.setValue(code, forHTTPHeaderField: "X-Beta-Code")
        }
        request.timeoutInterval = 60
        request.setValue(form.contentType, forHTTPHeaderField: "Content-Type")
        request.httpBody = form.finalize()

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch let error as URLError {
            throw APIError.network(error, host: requestURL.host ?? baseURL.host ?? "server")
        } catch {
            throw APIError.transport("Request failed: \(error.localizedDescription)")
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.badResponse }
        guard (200..<300).contains(http.statusCode) else {
            let chinese = LanguageRuntime.currentAPILanguageCode.hasPrefix("zh")
            switch http.statusCode {
            case 401: throw APIError.server(chinese ? "请输入有效的个人邀请码。" : "Enter a valid invitation code and try again.")
            case 503: throw APIError.server(chinese ? "分析服务暂不可用，请在30秒后重试。" : "Analysis unavailable. Try again in 30 seconds.")
            default:
                let body = try? JSONDecoder().decode(ServerError.self, from: data)
                throw APIError.server(body?.detail ?? "Server returned \(http.statusCode)")
            }
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    private struct ServerError: Decodable {
        let detail: String
    }
}
