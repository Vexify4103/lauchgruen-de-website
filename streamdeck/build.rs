//! Product information and icon, so Windows and virus scanners can see what this program is.
fn main() {
    #[cfg(windows)]
    {
        let mut info = winresource::WindowsResource::new();
        info.set_icon("icon.ico");
        info.set("ProductName", "Lauchgruen Win Challenge");
        info.set("FileDescription", "Stream Deck plugin for the Lauchgruen Win Challenge");
        info.set("CompanyName", "Lauchgruen");
        info.set("OriginalFilename", "lauchgruen-deck.exe");
        info.compile().expect("product information");
    }
}
