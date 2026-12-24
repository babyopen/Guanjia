import SwiftUI

@main
struct ChapuGuanjiaApp: App {
    @StateObject private var store = ShopStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .preferredColorScheme(preferredScheme)
        }
    }

    private var preferredScheme: ColorScheme? {
        switch store.state.settings.themeMode {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }
}
