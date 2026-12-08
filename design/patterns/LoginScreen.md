# LoginScreen

The sign-in screen: the login lockup (`design/logos/mama-logo-login.svg`) above the form; on a successful sign-in the lockup gives way to Mama's `wave`, played once, with a welcome line.

**The consumer provides** the form, the auth call and where to go next (`onDone` of the wave, about 2.8s).

**Do** show the lockup (the `-dark` file in dark mode) at 200–260pt on `canvas`, centred, with `space-5` around it. **Do** play `wave` once (it ends on the rest pose) and then navigate. **Don't** autoplay the wave before sign-in succeeds, or loop it.
