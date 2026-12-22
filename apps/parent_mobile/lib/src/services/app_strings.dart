class AppStrings {
  final String code;
  final String home;
  final String school;
  final String fees;
  final String inbox;
  final String account;
  final String payNow;
  final String results;
  final String register;
  final String message;

  const AppStrings({
    required this.code,
    required this.home,
    required this.school,
    required this.fees,
    required this.inbox,
    required this.account,
    required this.payNow,
    required this.results,
    required this.register,
    required this.message,
  });

  static AppStrings of(String lang) {
    switch (lang) {
      case 'tw':
        return const AppStrings(
          code: 'tw',
          home: 'Fie',
          school: 'Sukuu',
          fees: 'Sika',
          inbox: 'Krataa',
          account: 'Me Ho',
          payNow: 'Tua Sika',
          results: 'Nkontaabu',
          register: 'Ba Ase',
          message: 'Kyerɛw',
        );
      case 'ga':
        return const AppStrings(
          code: 'ga',
          home: 'Shia',
          school: 'Sukuu',
          fees: 'Shika',
          inbox: 'Sane',
          account: 'Mihe',
          payNow: 'Wo Shika',
          results: 'Nibii',
          register: 'Baa',
          message: 'Ŋma',
        );
      case 'ew':
        return const AppStrings(
          code: 'ew',
          home: 'Aƒe',
          school: 'Suku',
          fees: 'Ga',
          inbox: 'Nyawo',
          account: 'Ŋkɔ',
          payNow: 'Xe Fe',
          results: 'Dɔwɔwɔ',
          register: 'Vava',
          message: 'Ŋlɔ',
        );
      default:
        return const AppStrings(
          code: 'en',
          home: 'Home',
          school: 'School',
          fees: 'Fees',
          inbox: 'Inbox',
          account: 'Account',
          payNow: 'Pay',
          results: 'Results',
          register: 'Register',
          message: 'Message',
        );
    }
  }
}
