export class InnloggingsFeilError extends Error {
    constructor() {
        super("Du er ikke logget inn, eller innloggingen har utløpt. Last siden på nytt eller logg inn igjen.");
        this.name = "InnloggingsFeilError";
    }
}
